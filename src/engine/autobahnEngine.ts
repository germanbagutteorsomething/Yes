import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AUTOBAHN_REGION_LABELS,
  getAutobahnCar,
  type AutobahnCarSpec,
  type AutobahnEscortAlert,
  type AutobahnExitPrompt,
  type AutobahnGraphicsQuality,
  type AutobahnHudSnapshot,
  type AutobahnIncidentAlert,
  type AutobahnIncidentKind,
  type AutobahnMinimapEvent,
  type AutobahnMinimapIncident,
  type AutobahnMinimapTraffic,
  type AutobahnQuest,
  type AutobahnRadioStationId,
  type AutobahnRoadId,
  type AutobahnShiftingMode,
  type AutobahnTimeOfDay,
  type PoliceCallKind,
  type PoliceCallState,
  type PoliceDutyStats,
  type PolicePulloverState,
  type PolicePursuitState,
} from '../types/autobahn';
import { autobahnAudio } from './autobahnAudio';
import {
  buildCockpitRig,
  buildTrafficVehicle,
  type CockpitRig,
  type TrafficMeshBundle,
  type TrafficVehicleKind,
} from './autobahnModels';
import {
  buildAutobahnWorld,
  type AutobahnWorldData,
  type MinimapStaticData,
  type RoadExitDef,
  type RoadFrame,
  type RoadSegmentData,
} from './autobahnWorld';

interface TrafficActor {
  bundle: TrafficMeshBundle;
  kind: TrafficVehicleKind;
  roadId: AutobahnRoadId;
  enabled: boolean;
  emergency: boolean;
  mass: number;
  s: number;
  laneX: number;
  baseLaneX: number;
  dir: 1 | -1;
  speedMs: number;
  cruiseSpeedMs: number;
  latVel: number;
  spinYaw: number;
  spinVel: number;
  wreckedTimer: number;
  impactCooldown: number;
  braking: boolean;
  overtakenByPlayer: boolean;
  yieldAwarded: boolean;
  wheelAngle: number;
  civilianIndex: number;
}

interface RoadIncidentActor {
  kind: AutobahnIncidentKind;
  group: THREE.Group;
  hazardMat: THREE.MeshBasicMaterial;
  strobeHaloL?: THREE.MeshBasicMaterial;
  strobeHaloR?: THREE.MeshBasicMaterial;
  strobeHalo2L?: THREE.MeshBasicMaterial;
  strobeHalo2R?: THREE.MeshBasicMaterial;
  active: boolean;
  roadId: AutobahnRoadId;
  s: number;
  laneX: number;
  openLaneX: number;
  laneLabel: string;
  halfWidth: number;
  halfLength: number;
  bypassAwarded: boolean;
  collided: boolean;
  worldX: number;
  worldZ: number;
}

interface ConvoyMember {
  bundle: TrafficMeshBundle;
  offsetS: number; // + ahead of anchor, - behind anchor
}

interface RoadConvoyActor {
  kind: 'vip-escort' | 'oversize';
  members: ConvoyMember[];
  active: boolean;
  roadId: AutobahnRoadId;
  s: number;
  laneX: number;
  speedMs: number;
  rewardAwarded: boolean;
  worldX: number;
  worldZ: number;
}

export interface AutobahnEngineCallbacks {
  onHudUpdate: (snap: AutobahnHudSnapshot) => void;
  onCashEarned: (amountEur: number, reason: string) => void;
  onQuestComplete: (quest: AutobahnQuest) => void;
  onOvertake: () => void;
  onEmergencyYield: () => void;
  onDistanceKm: (totalKmDelta: number, bestSpeedKmh: number) => void;
}

interface TimePreset {
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  sunHex: number;
  sunInt: number;
  sunElev: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  exposure: number;
  lampInt: number;
  headlightAuto: boolean;
  cabinInt: number;
}

const TIME_PRESETS: Record<AutobahnTimeOfDay, TimePreset> = {
  morning: {
    skyHex: 0xc2d9ea,
    fogHex: 0xc8deee,
    fogDensity: 0.00145,
    sunHex: 0xffe4c4,
    sunInt: 2.35,
    sunElev: 22,
    hemiSky: 0xbfdbfe,
    hemiGround: 0x4b5539,
    hemiInt: 0.9,
    exposure: 1.05,
    lampInt: 0.35,
    headlightAuto: false,
    cabinInt: 0.25,
  },
  day: {
    skyHex: 0xaed0ea,
    fogHex: 0xb7d5ec,
    fogDensity: 0.00115,
    sunHex: 0xfff8eb,
    sunInt: 2.85,
    sunElev: 52,
    hemiSky: 0x93c5fd,
    hemiGround: 0x3f4e32,
    hemiInt: 1.05,
    exposure: 1.02,
    lampInt: 0.1,
    headlightAuto: false,
    cabinInt: 0.22,
  },
  golden: {
    skyHex: 0xdfa373,
    fogHex: 0xdba072,
    fogDensity: 0.00148,
    sunHex: 0xffa657,
    sunInt: 2.65,
    sunElev: 12,
    hemiSky: 0xfcd39a,
    hemiGround: 0x473a2c,
    hemiInt: 0.78,
    exposure: 1.06,
    lampInt: 0.9,
    headlightAuto: true,
    cabinInt: 0.38,
  },
  dusk: {
    skyHex: 0x344668,
    fogHex: 0x2e3c57,
    fogDensity: 0.0018,
    sunHex: 0xfb923c,
    sunInt: 1.15,
    sunElev: 5,
    hemiSky: 0x64748b,
    hemiGround: 0x1f2937,
    hemiInt: 0.62,
    exposure: 0.98,
    lampInt: 1.9,
    headlightAuto: true,
    cabinInt: 0.62,
  },
  night: {
    skyHex: 0x0b1220,
    fogHex: 0x0d1526,
    fogDensity: 0.0022,
    sunHex: 0x94a3b8,
    sunInt: 0.55,
    sunElev: 35,
    hemiSky: 0x1e293b,
    hemiGround: 0x0f172a,
    hemiInt: 0.42,
    exposure: 0.96,
    lampInt: 2.6,
    headlightAuto: true,
    cabinInt: 0.85,
  },
};

const CIVILIAN_COLORS = [
  '#1f2937', '#e5e7eb', '#334155', '#991b1b', '#1e3a8a',
  '#475569', '#0f766e', '#78350f', '#cbd5e1', '#18181b',
];

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const r = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).toLowerCase();
      return /swiftshader|llvmpipe|software|mesa offscreen/.test(r);
    }
  } catch {
    // ignore
  }
  return false;
}

function detectLowEndDevice(isSoftwareGl: boolean): boolean {
  if (isSoftwareGl) return true;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth < 768;
  return lowMem || lowCpu || (coarse && narrow);
}

function getVehicleMass(kind: TrafficVehicleKind): number {
  switch (kind) {
    case 'firetruck':
      return 6.8;
    case 'truck':
      return 5.8;
    case 'ambulance':
      return 2.8;
    case 'van':
      return 2.3;
    case 'suv':
      return 1.85;
    case 'polizei':
      return 1.45;
    default:
      return 1.28;
  }
}

const ROAD_TRAFFIC_PLAN: { roadId: AutobahnRoadId; fwd: number; onc: number; baseKmh: [number, number] }[] = [
  { roadId: 'a8-main', fwd: 34, onc: 20, baseKmh: [84, 174] },
  { roadId: 'city-munich', fwd: 10, onc: 7, baseKmh: [46, 72] },
  { roadId: 'landstrasse-b500', fwd: 9, onc: 6, baseKmh: [66, 98] },
  { roadId: 'city-augsburg', fwd: 8, onc: 6, baseKmh: [45, 68] },
  { roadId: 'landstrasse-garmisch', fwd: 8, onc: 6, baseKmh: [60, 92] },
];

export class AutobahnSimulationEngine {
  private container: HTMLElement;
  private callbacks: AutobahnEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private graphicsQuality: AutobahnGraphicsQuality = 'auto';
  private effectiveLowEnd = false;
  private gl: WebGLRenderingContext | WebGL2RenderingContext;

  private world: AutobahnWorldData;
  private cockpit: CockpitRig;
  private traffic: TrafficActor[] = [];
  private tmpSameRoadTraffic: TrafficActor[] = [];
  private incidents: RoadIncidentActor[] = [];
  private incidentSpawnTimer = 5;
  private incidentCounter = 0;
  private convoys: RoadConvoyActor[] = [];
  private convoySpawnTimer = 9;
  private convoyCounter = 0;
  private totalFwdCivilian = 0;
  private totalOncCivilian = 0;
  private shadowFrameCounter = 0;

  private sunLight: THREE.DirectionalLight;
  private sunDirOffset = new THREE.Vector3(160, 120, -140);
  private lastSunAnchor = new THREE.Vector3(99999, 0, 99999);
  private hemiLight: THREE.HemisphereLight;
  private playerHeadSpotL: THREE.SpotLight;
  private playerHeadSpotR: THREE.SpotLight;

  // Vehicle & player state
  private car: AutobahnCarSpec;
  private shiftingMode: AutobahnShiftingMode = 'auto';
  private timeOfDay: AutobahnTimeOfDay = 'golden';
  private radioStation: AutobahnRadioStationId = 'berlin-house';
  private trafficDensity = 90;
  private headlights = true;
  private turnSignal: -1 | 0 | 1 = 0;
  private blinkTimer = 0;
  private blinkOn = false;

  private running = false;
  private paused = false;
  private disposed = false;

  private currentRoadId: AutobahnRoadId = 'a8-main';
  private roadS = 0;
  private laneX = 6.75; // middle German lane
  private steerAngleRad = 0; // actual front-wheel steering angle
  private headingOffsetRad = 0; // car nose yaw offset vs road tangent (+right / -left)
  private lateralG = 0;
  private revBlip = 0;
  private shiftCutTimer = 0;
  private paddleKickL = 0;
  private paddleKickR = 0;
  private shiftHint: 'up' | 'down' | null = null;
  private paddleBaseZL = -0.5;
  private paddleBaseZR = -0.5;
  private speedMs = 0; // forward speed (negative = reverse)
  private gear = 1; // -1=R, 0=N, 1..gears
  private rpm = 850;
  private fuelPct = 100;
  private cashEur = 0;
  private distanceM = 0;
  private lastReportedDistanceM = 0;
  private bestSessionSpeedKmh = 0;
  private activeExitPrompt: AutobahnExitPrompt | null = null;
  private pendingExitDef: RoadExitDef | null = null;
  private exitCooldown = 0;
  private kickdownCooldown = 0;

  // Police Mode (Polizei Duty) state — zero extra PointLights!
  private policeMode = false;
  private policeLightsOn = false;
  private policeSirenOn = false;
  private policeStats: PoliceDutyStats = { stops: 0, arrests: 0, calls: 0 };
  private policeCall: {
    id: string;
    kind: PoliceCallKind;
    codeLabel: string;
    roadBadge: string;
    title: string;
    subtitle: string;
    rewardEur: number;
    accepted: boolean;
    roadId: AutobahnRoadId;
    s: number;
    worldX: number;
    worldZ: number;
    linkedIncident: RoadIncidentActor | null;
  } | null = null;
  private policeCallTimer = 2.0;
  private policeCallSeq = 1;
  private pullOverActor: TrafficActor | null = null;
  private pullOverReason = '';
  private pullOverProgress = 0;
  private pullOverReward = 380;
  private pursuitBundle: TrafficMeshBundle | null = null;
  private pursuitActive = false;
  private pursuitRoadId: AutobahnRoadId = 'a8-main';
  private pursuitS = 0;
  private pursuitLaneX = 3.05;
  private pursuitTargetLaneX = 3.05;
  private pursuitLaneTimer = 2.0;
  private pursuitSpeedMs = 46;
  private pursuitIntegrity = 100;
  private pursuitPitHits = 0;
  private pursuitDisabled = false;
  private pursuitSpinYaw = 0;
  private pursuitSpinVel = 0;
  private pursuitLatVel = 0;
  private pursuitArrestPct = 0;
  private pursuitSuspectName = 'Red GT Coupé';
  private pursuitReward = 1600;
  private pursuitWorldX = 0;
  private pursuitWorldZ = 0;
  private pursuitWheelAngle = 0;
  private pursuitHazardMat: THREE.MeshBasicMaterial | null = null;
  private pitCooldown = 0;

  private get currentRoad(): RoadSegmentData {
    return this.world.roads[this.currentRoadId];
  }

  // Freelook & feel
  private lookYaw = 0;
  private draggingLook = false;
  private lastDragX = 0;
  private pitchBounce = 0;
  private rollTilt = 0;
  private crashShake = 0;
  private crashFlash = 0;
  private crashCooldown = 0;
  private crashLatVel = 0;
  private crashYawVel = 0;
  private vehicleHealthPct = 100;
  private trapCooldown = 0;
  private refuelTimer = 0;
  private elapsedTime = 0;

  // Notice banner
  private noticeText: string | null = null;
  private noticeTone: 'info' | 'cash' | 'warning' | 'emergency' = 'info';
  private noticeTimer = 0;

  // Quests
  private quests: AutobahnQuest[] = [];
  private activeQuestId: string | null = null;
  private questCounter = 1;
  private smoothTimer = 0;

  // Input flags
  private keys = new Set<string>();
  private touchControls = { left: false, right: false, gas: false, brake: false };
  private analogSteer: number | null = null;

  // Reusable math objects (zero allocations per frame)
  private readonly tmpFrame: RoadFrame = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    regionId: 'a8-munich',
  };
  private readonly tmpTrfFrame: RoadFrame = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    regionId: 'a8-munich',
  };
  private readonly tmpLookTarget = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpForward = new THREE.Vector3();

  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private lastFrameMs = 0;
  private lastHudMs = 0;
  private lastClusterMs = 0;
  private hudIntervalMs = 85;
  private clusterIntervalMs = 42;
  private contextLostHandler: (e: Event) => void;
  private contextRestoredHandler: () => void;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initial: {
      carId: string;
      shiftingMode: AutobahnShiftingMode;
      timeOfDay: AutobahnTimeOfDay;
      radioStation: AutobahnRadioStationId;
      cashEur: number;
      trafficDensity?: number;
      graphicsQuality?: AutobahnGraphicsQuality;
    },
    callbacks: AutobahnEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.car = getAutobahnCar(initial.carId);
    this.shiftingMode = initial.shiftingMode;
    this.timeOfDay = initial.timeOfDay;
    this.radioStation = initial.radioStation;
    this.cashEur = initial.cashEur;
    if (typeof initial.trafficDensity === 'number' && Number.isFinite(initial.trafficDensity)) {
      this.trafficDensity = Math.max(0, Math.min(100, Math.round(initial.trafficDensity)));
    }
    if (initial.graphicsQuality) {
      this.graphicsQuality = initial.graphicsQuality;
    }
    this.rpm = this.car.idleRpm;

    autobahnAudio.setEngineVoice(this.car.engineVoice);
    autobahnAudio.setRadioStation(this.radioStation);

    // WebGLRenderer with safe software-GL & low-end mobile detection
    const canvas = document.createElement('canvas');
    const glCtx = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
      ?? canvas.getContext('webgl', { antialias: true });
    this.isSoftwareGl = glCtx ? detectSoftwareGl(glCtx) : false;
    this.effectiveLowEnd = this.computeEffectiveLowEnd();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.effectiveLowEnd,
      powerPreference: 'high-performance',
    });
    this.gl = this.renderer.getContext();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    // Scene & Environment (skip IBL envMap on low-end GPUs for huge shader speedup!)
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.effectiveLowEnd ? null : this.envRT.texture;
    this.scene.fog = new THREE.FogExp2(0xdba072, 0.0014);

    // Camera (First-person only!)
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 2600);
    this.scene.add(this.camera);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xfcd39a, 0x473a2c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb56b, 2.5);
    this.sunLight.position.set(160, 120, -140);
    this.sunLight.shadow.camera.left = -90;
    this.sunLight.shadow.camera.right = 90;
    this.sunLight.shadow.camera.top = 90;
    this.sunLight.shadow.camera.bottom = -90;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.03;
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Player twin headlights attached to camera forward
    this.playerHeadSpotL = new THREE.SpotLight(0xfffbeb, 0, 95, Math.PI / 5.2, 0.45, 1.15);
    this.playerHeadSpotL.position.set(-0.55, -0.45, -1.2);
    this.playerHeadSpotL.target.position.set(-1.5, -1.8, -36);
    this.camera.add(this.playerHeadSpotL, this.playerHeadSpotL.target);

    this.playerHeadSpotR = new THREE.SpotLight(0xfffbeb, 0, 95, Math.PI / 5.2, 0.45, 1.15);
    this.playerHeadSpotR.position.set(1.15, -0.45, -1.2);
    this.playerHeadSpotR.target.position.set(1.8, -1.8, -36);
    this.camera.add(this.playerHeadSpotR, this.playerHeadSpotR.target);

    // World & Cockpit
    const maxAniso = this.effectiveLowEnd ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildAutobahnWorld(maxAniso, this.effectiveLowEnd);
    this.scene.add(this.world.group);

    this.cockpit = buildCockpitRig(this.car);
    this.paddleBaseZL = this.cockpit.paddleLeft.position.z;
    this.paddleBaseZR = this.cockpit.paddleRight.position.z;
    this.camera.add(this.cockpit.group);

    this.currentRoadId = 'a8-main';
    this.roadS = this.world.totalLength * 0.015;
    this.laneX = 6.75;

    // Spawn expanded multi-road AI traffic, emergency fleet, pooled road incidents, live convoys & pursuit coupe
    this.spawnTraffic();
    this.initIncidentPool();
    this.initConvoyPool();
    this.initPursuitPool();
    this.applyGraphicsQuality();
    this.applyTimeOfDay(this.timeOfDay);
    this.seedQuests();

    // Pointer freelook & keyboard events
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.contextLostHandler = (e) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.contextRestoredHandler = () => {
      if (!this.disposed) this.startLoop();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.contextRestoredHandler);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Pre-warm shaders & start live preview render right away (zero first-pass stutter!)
    this.positionCamera(0.016);
    this.stepTraffic(0.016);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.cockpit.updateCluster({
      speedKmh: 0,
      rpm: this.rpm,
      redlineRpm: this.car.redlineRpm,
      gear: this.gear,
      mode: this.shiftingMode,
      shiftHint: null,
      fuelPct: this.fuelPct,
      headlights: this.headlights,
      turnSignal: this.turnSignal,
      blinkOn: false,
      minIntervalMs: 0,
    });
    this.cockpit.updateRadio({
      stationId: this.radioStation,
      cashEur: this.cashEur,
      regionName: AUTOBAHN_REGION_LABELS[this.currentRoad.regionAtS(this.roadS)].name,
      routeBadge: this.currentRoad.routeBadge,
      speedLimitKmh: this.currentRoad.speedLimitKmh,
      questLabel: null,
      time: 0,
      minIntervalMs: 0,
    });
    this.emitHud();
    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  private computeEffectiveLowEnd(): boolean {
    if (this.graphicsQuality === 'low') return true;
    if (this.graphicsQuality === 'high' || this.graphicsQuality === 'medium') return this.isSoftwareGl;
    return detectLowEndDevice(this.isSoftwareGl);
  }

  private applyGraphicsQuality(): void {
    this.effectiveLowEnd = this.computeEffectiveLowEnd();
    const dpr = window.devicePixelRatio || 1;
    let targetRatio = 1;
    let farPlane = 1250;
    let useShadows = false;

    if (this.graphicsQuality === 'high' && !this.isSoftwareGl) {
      targetRatio = Math.min(dpr, 1.75);
      farPlane = 2850;
      useShadows = true;
      this.hudIntervalMs = 80;
      this.clusterIntervalMs = 55;
    } else if (this.graphicsQuality === 'medium' && !this.isSoftwareGl) {
      targetRatio = Math.min(dpr, 1.2);
      farPlane = 1900;
      useShadows = false;
      this.hudIntervalMs = 100;
      this.clusterIntervalMs = 88;
    } else if (this.effectiveLowEnd) {
      targetRatio = Math.min(dpr, 0.9);
      farPlane = 1400;
      useShadows = false;
      this.hudIntervalMs = 135;
      this.clusterIntervalMs = 120;
    } else {
      // auto on desktop GPU — silky pacing with throttled shadow updates
      targetRatio = Math.min(dpr, 1.3);
      farPlane = 2200;
      useShadows = true;
      this.hudIntervalMs = 90;
      this.clusterIntervalMs = 72;
    }

    this.scene.environment = this.effectiveLowEnd ? null : this.envRT.texture;
    this.renderer.setPixelRatio(targetRatio);
    this.renderer.shadowMap.enabled = useShadows;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = useShadows;
    this.sunLight.castShadow = useShadows;
    this.camera.far = farPlane;
    this.camera.updateProjectionMatrix();
    this.handleResize();
    this.applyTimeOfDay(this.timeOfDay);
  }

  private initIncidentPool(): void {
    const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 6);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, envMapIntensity: 0.1 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, envMapIntensity: 0.1 });
    const triGeo = new THREE.ConeGeometry(0.45, 0.75, 3);
    const triMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const barGeo = new THREE.BoxGeometry(2.6, 0.36, 0.16);
    const barPostGeo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    const barMat = new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.5 });

    const stripeRingGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.15, 6);
    const hazardBulbGeo = new THREE.SphereGeometry(0.24, 6, 6);
    const beaconBulbGeo = new THREE.SphereGeometry(0.32, 6, 6);

    const makeCone = (x: number, z: number) => {
      const g = new THREE.Group();
      const c = new THREE.Mesh(coneGeo, coneMat);
      c.position.y = 0.36;
      const ring = new THREE.Mesh(stripeRingGeo, stripeMat);
      ring.position.y = 0.36;
      g.add(c, ring);
      g.position.set(x, 0, z);
      return g;
    };

    const kinds: AutobahnIncidentKind[] = ['pileup', 'accident', 'roadwork', 'breakdown'];
    for (const kind of kinds) {
      const group = new THREE.Group();
      group.visible = false;
      const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      let strobeHaloL: THREE.MeshBasicMaterial | undefined;
      let strobeHaloR: THREE.MeshBasicMaterial | undefined;
      let strobeHalo2L: THREE.MeshBasicMaterial | undefined;
      let strobeHalo2R: THREE.MeshBasicMaterial | undefined;

      if (kind === 'pileup') {
        // HUGE MULTI-VEHICLE PILEUP (blocks 2 lanes & triggers a real STAU traffic jam!)
        const van = buildTrafficVehicle('van', '#f1f5f9');
        van.group.position.set(-1.35, 0, -2.5);
        van.group.rotation.y = 0.58;
        const suv = buildTrafficVehicle('suv', '#1e293b');
        suv.group.position.set(1.5, 0, 1.2);
        suv.group.rotation.y = -0.64;
        const wreck = buildTrafficVehicle('sedan', '#dc2626');
        wreck.group.position.set(-0.35, 0, 6.2);
        wreck.group.rotation.y = 1.05;
        group.add(van.group, suv.group, wreck.group);

        const pol = buildTrafficVehicle('polizei');
        pol.group.position.set(-1.6, 0, 15.8);
        pol.group.rotation.y = -0.22;
        strobeHaloL = pol.strobeHaloL;
        strobeHaloR = pol.strobeHaloR;

        const fire = buildTrafficVehicle('firetruck');
        fire.group.position.set(1.75, 0, 19.5);
        fire.group.rotation.y = 0.14;
        strobeHalo2L = fire.strobeHaloL;
        strobeHalo2R = fire.strobeHaloR;
        group.add(pol.group, fire.group);

        for (const [hx, hz] of [[-2.0, -5.0], [1.9, -1.5], [-1.0, 4.2]]) {
          const h = new THREE.Mesh(hazardBulbGeo, hazardMat);
          h.position.set(hx, 0.78, hz);
          group.add(h);
        }
        const tri = new THREE.Mesh(triGeo, triMat);
        tri.position.set(-1.2, 0.38, -32);
        group.add(tri);
        for (const bz of [-11, -13]) {
          const b = new THREE.Mesh(barGeo, barMat);
          b.position.set(bz === -11 ? -1.4 : 1.4, 0.82, bz);
          group.add(b);
        }
        group.add(
          makeCone(-2.6, -28), makeCone(-1.4, -22), makeCone(0.2, -19),
          makeCone(1.8, -16), makeCone(2.6, -8), makeCone(2.4, 8), makeCone(-2.4, 10)
        );
      } else if (kind === 'accident') {
        const crashed = buildTrafficVehicle('sedan', '#b91c1c');
        crashed.group.rotation.y = 0.42;
        const pol = buildTrafficVehicle('polizei');
        pol.group.position.set(0.35, 0, 12.5);
        pol.group.rotation.y = -0.18;
        group.add(crashed.group, pol.group);
        strobeHaloL = pol.strobeHaloL;
        strobeHaloR = pol.strobeHaloR;

        const hL = new THREE.Mesh(hazardBulbGeo, hazardMat);
        hL.position.set(-0.78, 0.72, -2.1);
        const hR = new THREE.Mesh(hazardBulbGeo, hazardMat);
        hR.position.set(0.78, 0.72, -2.1);
        const tri = new THREE.Mesh(triGeo, triMat);
        tri.position.set(0, 0.38, -26);
        group.add(hL, hR, tri, makeCone(-1.4, -22), makeCone(-0.6, -15), makeCone(0.4, -9), makeCone(1.1, -3), makeCone(1.3, 6));
      } else if (kind === 'roadwork') {
        const van = buildTrafficVehicle('van', '#eab308');
        van.group.position.set(0, 0, 10);
        group.add(van.group);

        for (const bz of [-8, 0]) {
          const b = new THREE.Mesh(barGeo, barMat);
          b.position.set(0, 0.82, bz);
          const pL = new THREE.Mesh(barPostGeo, stripeMat);
          pL.position.set(-1.1, 0.5, bz);
          const pR = new THREE.Mesh(barPostGeo, stripeMat);
          pR.position.set(1.1, 0.5, bz);
          group.add(b, pL, pR);
        }
        const beacon = new THREE.Mesh(beaconBulbGeo, hazardMat);
        beacon.position.set(0, 1.38, -8);
        group.add(
          beacon,
          makeCone(-1.5, -26), makeCone(-0.9, -21), makeCone(-0.3, -16),
          makeCone(0.4, -12), makeCone(1.3, -4), makeCone(1.3, 4)
        );
      } else {
        const car = buildTrafficVehicle('hatchback', '#334155');
        car.group.rotation.y = 0.08;
        const hL = new THREE.Mesh(hazardBulbGeo, hazardMat);
        hL.position.set(-0.75, 0.72, -1.9);
        const hR = new THREE.Mesh(hazardBulbGeo, hazardMat);
        hR.position.set(0.75, 0.72, -1.9);
        const tri = new THREE.Mesh(triGeo, triMat);
        tri.position.set(0, 0.38, -22);
        group.add(car.group, hL, hR, tri, makeCone(-0.9, -16), makeCone(0.1, -10), makeCone(0.9, -4));
      }

      this.scene.add(group);
      this.incidents.push({
        kind,
        group,
        hazardMat,
        strobeHaloL,
        strobeHaloR,
        strobeHalo2L,
        strobeHalo2R,
        active: false,
        roadId: 'a8-main',
        s: 0,
        laneX: 10.45,
        openLaneX: 3.05,
        laneLabel: 'Right lane',
        halfWidth: kind === 'pileup' ? 3.55 : 1.85,
        halfLength: kind === 'pileup' ? 22 : kind === 'accident' ? 14 : kind === 'roadwork' ? 16 : 6,
        bypassAwarded: false,
        collided: false,
        worldX: 0,
        worldZ: 0,
      });
    }
  }

  private initConvoyPool(): void {
    // 1. Live VIP Police Escort Convoy (Staatskonvoi — player SEES & yields to it!)
    const leadPol = buildTrafficVehicle('polizei');
    const limo = buildTrafficVehicle('limo', '#0c0f14');
    const rearPol = buildTrafficVehicle('polizei');
    this.scene.add(leadPol.group, limo.group, rearPol.group);
    leadPol.group.visible = limo.group.visible = rearPol.group.visible = false;
    this.convoys.push({
      kind: 'vip-escort',
      members: [
        { bundle: leadPol, offsetS: 17 },
        { bundle: limo, offsetS: 0 },
        { bundle: rearPol, offsetS: -17 },
      ],
      active: false,
      roadId: 'a8-main',
      s: 0,
      laneX: 3.05,
      speedMs: 36,
      rewardAwarded: false,
      worldX: 0,
      worldZ: 0,
    });

    // 2. Live Oversize Heavy Transport (Schwertransport + yellow BF3 escort van!)
    const heavy = buildTrafficVehicle('oversize', '#d97706');
    const bf3 = buildTrafficVehicle('van', '#facc15');
    this.scene.add(heavy.group, bf3.group);
    heavy.group.visible = bf3.group.visible = false;
    this.convoys.push({
      kind: 'oversize',
      members: [
        { bundle: heavy, offsetS: 0 },
        { bundle: bf3, offsetS: -18 },
      ],
      active: false,
      roadId: 'a8-main',
      s: 0,
      laneX: 10.45,
      speedMs: 17,
      rewardAwarded: false,
      worldX: 0,
      worldZ: 0,
    });
  }

  private initPursuitPool(): void {
    const bundle = buildTrafficVehicle('coupe', '#dc2626');
    bundle.group.visible = false;
    const hMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const hGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const hL = new THREE.Mesh(hGeo, hMat);
    hL.position.set(-0.72, 0.72, -2.05);
    const hR = new THREE.Mesh(hGeo, hMat);
    hR.position.set(0.72, 0.72, -2.05);
    bundle.group.add(hL, hR);
    this.scene.add(bundle.group);
    this.pursuitBundle = bundle;
    this.pursuitHazardMat = hMat;
  }

  public togglePoliceMode(): void {
    this.policeMode = !this.policeMode;
    if (this.policeMode) {
      this.policeLightsOn = true;
      this.policeSirenOn = true;
      this.policeCallTimer = 1.6;
      this.setNotice('POLIZEI ON DUTY · Traffic yields right & left!', 'emergency', 3.4);
      autobahnAudio.playShift('up');
    } else {
      this.policeLightsOn = false;
      this.policeSirenOn = false;
      this.clearPoliceTasks();
      this.setNotice('Off Duty · Returned to civilian driving', 'info', 2.4);
    }
  }

  public togglePoliceLights(): void {
    if (!this.policeMode) return;
    this.policeLightsOn = !this.policeLightsOn;
    if (!this.policeLightsOn) this.policeSirenOn = false;
    this.setNotice(
      this.policeLightsOn ? 'Blue Lights ON · Rettungsgasse active' : 'Blue Lights OFF',
      this.policeLightsOn ? 'emergency' : 'info',
      1.8
    );
  }

  public togglePoliceSiren(): void {
    if (!this.policeMode) return;
    this.policeSirenOn = !this.policeSirenOn;
    if (this.policeSirenOn) this.policeLightsOn = true;
    autobahnAudio.unlock();
    this.setNotice(this.policeSirenOn ? 'Martinshorn Siren ON' : 'Martinshorn Siren OFF', 'info', 1.5);
  }

  public clearPoliceTasks(): void {
    this.policeCall = null;
    this.pullOverActor = null;
    this.pullOverProgress = 0;
    if (this.pursuitActive) {
      this.pursuitActive = false;
      if (this.pursuitBundle) this.pursuitBundle.group.visible = false;
    }
  }

  private findPullOverCandidate(): TrafficActor | null {
    if (!this.policeMode || !this.running || this.paused) return null;
    const road = this.currentRoad;
    let best: TrafficActor | null = null;
    let bestGap = Infinity;
    for (let i = 0; i < this.traffic.length; i++) {
      const a = this.traffic[i];
      if (!a.enabled || a.emergency || a.dir !== 1 || a.roadId !== this.currentRoadId) continue;
      if (a === this.pullOverActor) continue;
      const gap = this.roadForwardDiff(this.roadS, a.s, road);
      if (gap > 8 && gap < 85 && gap < bestGap) {
        bestGap = gap;
        best = a;
      }
    }
    return best;
  }

  public triggerPullOver(): void {
    if (!this.policeMode || !this.running || this.paused) return;
    if (this.pullOverActor) {
      this.pullOverActor = null;
      this.pullOverProgress = 0;
      this.setNotice('Traffic stop released', 'info', 1.8);
      return;
    }
    const target = this.findPullOverCandidate();
    if (!target) {
      this.setNotice('No vehicle ahead in pull-over range (8–85m)', 'warning', 2.0);
      return;
    }
    const reasons = ['Speeding Violation', 'Broken Taillight', 'Expired TÜV Badge', 'Unsafe Lane Change'];
    this.pullOverActor = target;
    this.pullOverReason = reasons[(this.policeCallSeq++) % reasons.length];
    this.pullOverProgress = 0;
    this.pullOverReward = 350 + Math.floor(Math.random() * 4) * 50;
    this.policeLightsOn = true;
    this.setNotice(`PULL OVER: ${this.pullOverReason} · Stop behind suspect`, 'emergency', 3.0);
    autobahnAudio.playHorn();
  }

  public requestPoliceCall(): void {
    if (!this.policeMode) {
      this.togglePoliceMode();
      return;
    }
    if (this.pursuitActive) {
      this.setNotice('Finish or cancel active pursuit first', 'warning', 1.8);
      return;
    }
    this.spawnPoliceCall();
  }

  public acceptPoliceCall(): void {
    if (!this.policeMode || !this.policeCall || this.policeCall.accepted) return;
    const call = this.policeCall;
    call.accepted = true;
    this.policeLightsOn = true;
    this.policeSirenOn = true;
    if (
      call.kind === 'pursuit' ||
      call.kind === 'speeder' ||
      call.kind === 'wrongway' ||
      call.kind === 'streetrace' ||
      call.kind === 'check'
    ) {
      const highSpeed = call.kind === 'pursuit' || call.kind === 'wrongway' || call.kind === 'streetrace';
      this.launchPursuit(highSpeed, call.s, call.kind);
      const msg =
        call.kind === 'wrongway'
          ? 'GEISTERFAHRER! Intercept & PIT before head-on crash!'
          : call.kind === 'streetrace'
            ? 'STREET RACER! Catch & PIT rear quarter!'
            : `CODE 3: ${call.title} · Catch & PIT rear quarter!`;
      this.setNotice(msg, 'emergency', 3.4);
    } else {
      // Spawn incident at the distant call marker so it waits for you when you arrive
      if (!call.linkedIncident || !call.linkedIncident.active) {
        const spawned = this.trySpawnIncidentAhead(900, 1800, call.s);
        if (spawned) {
          call.linkedIncident = spawned;
          call.roadId = spawned.roadId;
          call.s = spawned.s;
          call.worldX = spawned.worldX;
          call.worldZ = spawned.worldZ;
        }
      }
      this.setNotice(`RESPONDING: ${call.title} · Slow near scene to secure`, 'emergency', 3.2);
    }
  }

  public cancelPoliceCall(): void {
    if (!this.policeCall && !this.pursuitActive) return;
    this.policeCall = null;
    if (this.pursuitActive) {
      this.pursuitActive = false;
      if (this.pursuitBundle) this.pursuitBundle.group.visible = false;
    }
    this.policeCallTimer = 5;
    this.setNotice('Dispatch call cancelled — standing by', 'info', 1.8);
  }

  private launchPursuit(isHighSpeed: boolean, callS?: number, callKind?: PoliceCallKind): void {
    if (!this.pursuitBundle) return;
    const road = this.currentRoad;
    const minAhead = road.kind === 'autobahn' ? (isHighSpeed ? 780 : 620) : 340;
    const maxAhead = road.kind === 'autobahn' ? (isHighSpeed ? 1350 : 1020) : 620;
    const ahead = minAhead + Math.random() * (maxAhead - minAhead);
    if (!road.closed && this.roadS + minAhead > road.totalLength - 220) return;

    this.pursuitActive = true;
    this.pursuitRoadId = road.id;
    this.pursuitS =
      typeof callS === 'number'
        ? callS
        : road.closed
          ? (this.roadS + ahead) % road.totalLength
          : Math.min(road.totalLength - 240, this.roadS + ahead);
    this.pursuitLaneX = road.forwardLanesX[0] ?? 2.5;
    this.pursuitTargetLaneX = this.pursuitLaneX;
    this.pursuitLaneTimer = 1.6;
    const baseKmh =
      road.kind === 'autobahn'
        ? callKind === 'streetrace'
          ? 228
          : isHighSpeed
            ? 212
            : 172
        : isHighSpeed
          ? 114
          : 95;
    this.pursuitSpeedMs = Math.min(baseKmh, this.car.topSpeedKmh * 0.92) / 3.6;
    this.pursuitIntegrity = 100;
    this.pursuitPitHits = 0;
    this.pursuitDisabled = false;
    this.pursuitSpinYaw = 0;
    this.pursuitSpinVel = 0;
    this.pursuitLatVel = 0;
    this.pursuitArrestPct = 0;
    this.pursuitReward =
      callKind === 'wrongway'
        ? 2100
        : callKind === 'streetrace'
          ? 1900
          : isHighSpeed
            ? 1650
            : callKind === 'check'
              ? 850
              : 950;
    const names =
      callKind === 'wrongway'
        ? ['Geisterfahrer (M-X 666)', 'Wrong-Way Driver (B-GF 12)', 'Erratic Driver (N-WW 81)']
        : callKind === 'streetrace'
          ? ['Street Racer (S-AMG 63)', 'Illegal Racer (M-GT 69)', 'Midnight Runner (HH-V8 400)']
          : callKind === 'check'
            ? ['Suspect Coupé (K-RR 911)', 'Wanted Vehicle (F-EX 33)', 'Fleeing Inspection (M-AB 72)']
            : isHighSpeed
              ? ['Fleeing GT Coupé (M-RS 420)', 'Stolen Sport Coupé (S-GT 88)', 'Evading BiTurbo (B-Z 666)']
              : ['Speeding Coupé (M-XX 911)', 'Reckless Driver (A-SP 240)', 'Highway Speeder (B-RK 77)'];
    this.pursuitSuspectName = names[(this.policeCallSeq++) % names.length];
    road.sampleFrame(this.pursuitS, this.tmpTrfFrame);
    this.pursuitWorldX = this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * this.pursuitLaneX;
    this.pursuitWorldZ = this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * this.pursuitLaneX;
    this.pursuitBundle.group.visible = true;
  }

  private spawnPoliceCall(): void {
    const road = this.currentRoad;
    const roll = Math.random();
    const id = `call-${this.policeCallSeq++}`;
    const isAutobahn = road.kind === 'autobahn';

    const distFor = (aMin: number, aMax: number, bMin: number, bMax: number): number => {
      const dist = isAutobahn ? aMin + Math.random() * (aMax - aMin) : bMin + Math.random() * (bMax - bMin);
      if (road.closed) return (this.roadS + dist) % road.totalLength;
      return Math.min(road.totalLength - 220, this.roadS + dist);
    };

    if (roll < 0.22) {
      const s = distFor(880, 1520, 380, 740);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'pursuit',
        codeLabel: '110 · CODE 3',
        roadBadge: road.routeBadge,
        title: 'High-Speed Pursuit',
        subtitle: 'Catch fleeing coupe & PIT rear quarter to disable',
        rewardEur: 1650,
        accepted: false,
        roadId: road.id,
        s,
        worldX: this.tmpTrfFrame.pos.x,
        worldZ: this.tmpTrfFrame.pos.z,
        linkedIncident: null,
      };
    } else if (roll < 0.36) {
      const s = distFor(920, 1650, 380, 760);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'wrongway',
        codeLabel: '110 · GEISTERFAHRER',
        roadBadge: road.routeBadge,
        title: 'Wrong-Way Threat',
        subtitle: 'Urgent intercept — PIT suspect off carriageway!',
        rewardEur: 2100,
        accepted: false,
        roadId: road.id,
        s,
        worldX: this.tmpTrfFrame.pos.x,
        worldZ: this.tmpTrfFrame.pos.z,
        linkedIncident: null,
      };
    } else if (roll < 0.50) {
      const s = distFor(850, 1480, 380, 720);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'streetrace',
        codeLabel: '110 · RENNEN',
        roadBadge: road.routeBadge,
        title: 'Illegal Street Race',
        subtitle: 'High-speed runner weaving traffic — intercept & PIT',
        rewardEur: 1900,
        accepted: false,
        roadId: road.id,
        s,
        worldX: this.tmpTrfFrame.pos.x,
        worldZ: this.tmpTrfFrame.pos.z,
        linkedIncident: null,
      };
    } else if (roll < 0.64) {
      const s = distFor(720, 1280, 360, 680);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'speeder',
        codeLabel: '110 · INTERCEPT',
        roadBadge: road.routeBadge,
        title: 'Reckless Speeder',
        subtitle: 'Intercept ahead — PIT or box in to stop',
        rewardEur: 950,
        accepted: false,
        roadId: road.id,
        s,
        worldX: this.tmpTrfFrame.pos.x,
        worldZ: this.tmpTrfFrame.pos.z,
        linkedIncident: null,
      };
    } else if (roll < 0.74) {
      const s = distFor(640, 1120, 320, 600);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'check',
        codeLabel: '110 · KONTROLLE',
        roadBadge: road.routeBadge,
        title: 'Wanted Vehicle Check',
        subtitle: 'Suspect refusing stop — catch & disable',
        rewardEur: 850,
        accepted: false,
        roadId: road.id,
        s,
        worldX: this.tmpTrfFrame.pos.x,
        worldZ: this.tmpTrfFrame.pos.z,
        linkedIncident: null,
      };
    } else if (roll < 0.85) {
      const existing = this.incidents.find(
        (i) => i.active && i.roadId === road.id && this.roadForwardDiff(this.roadS, i.s, road) > 450
      );
      const s = existing ? existing.s : distFor(980, 1780, 420, 860);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: 'debris',
        codeLabel: '110 · GEFAHR',
        roadBadge: road.routeBadge,
        title: 'Lane Hazard & Debris',
        subtitle: 'Respond Code 3 & slow near hazard to clear lane',
        rewardEur: 900,
        accepted: false,
        roadId: road.id,
        s,
        worldX: existing?.worldX ?? this.tmpTrfFrame.pos.x,
        worldZ: existing?.worldZ ?? this.tmpTrfFrame.pos.z,
        linkedIncident: existing ?? null,
      };
    } else {
      const existing = this.incidents.find(
        (i) => i.active && i.roadId === road.id && this.roadForwardDiff(this.roadS, i.s, road) > 450
      );
      const isPileup = existing ? existing.kind === 'pileup' : Math.random() > 0.4 && road.forwardLanesX.length >= 3;
      const s = existing ? existing.s : distFor(1150, 2150, 480, 960);
      road.sampleFrame(s, this.tmpTrfFrame);
      this.policeCall = {
        id,
        kind: isPileup ? 'pileup' : 'accident',
        codeLabel: isPileup ? '110 · STAU' : '110 · UNFALL',
        roadBadge: road.routeBadge,
        title: isPileup ? 'Major Highway Pileup' : 'Traffic Accident Response',
        subtitle: 'Run Code 3 & slow near scene to secure traffic',
        rewardEur: isPileup ? 1250 : 900,
        accepted: false,
        roadId: road.id,
        s,
        worldX: existing?.worldX ?? this.tmpTrfFrame.pos.x,
        worldZ: existing?.worldZ ?? this.tmpTrfFrame.pos.z,
        linkedIncident: existing ?? null,
      };
    }
    const dM = Math.round(this.roadAbsDist(this.roadS, this.policeCall.s, road));
    const dStr = dM >= 1000 ? `${(dM / 1000).toFixed(1)} km` : `${dM}m`;
    this.setNotice(`DISPATCH ${this.policeCall.codeLabel}: ${this.policeCall.title} (${dStr})`, 'emergency', 3.4);
  }

  private stepPoliceDuty(dt: number): void {
    if (this.pitCooldown > 0) this.pitCooldown -= dt;
    if (!this.policeMode || !this.running || this.paused) {
      if (this.pursuitBundle && !this.pursuitActive) this.pursuitBundle.group.visible = false;
      return;
    }
    const road = this.currentRoad;

    // 1. Pull-over stop progression
    if (this.pullOverActor) {
      const actor = this.pullOverActor;
      if (!actor.enabled || actor.roadId !== this.currentRoadId) {
        this.pullOverActor = null;
        this.pullOverProgress = 0;
      } else {
        const gap = this.roadForwardDiff(this.roadS, actor.s, road);
        if (gap < -120 || gap > 220) {
          this.pullOverActor = null;
          this.pullOverProgress = 0;
          this.setNotice('Lost sight of stopped vehicle', 'warning', 2.0);
        } else if (actor.speedMs < 2.2 && Math.abs(gap) < 28 && Math.abs(this.speedMs) < 9.5) {
          this.pullOverProgress = Math.min(100, this.pullOverProgress + dt * 58);
          if (this.pullOverProgress >= 100) {
            const reward = this.pullOverReward;
            const reason = this.pullOverReason;
            this.policeStats.stops += 1;
            this.pullOverActor = null;
            this.pullOverProgress = 0;
            this.awardCash(reward, `Citation Issued (${reason})!`);
          }
        }
      }
    }

    // 2. Active high-speed pursuit with REAL PIT maneuver spinout physics!
    if (this.pursuitActive && this.pursuitBundle) {
      if (this.pursuitRoadId !== this.currentRoadId) {
        this.pursuitRoadId = this.currentRoadId;
        this.pursuitS = road.closed ? (this.roadS + 320) % road.totalLength : Math.min(road.totalLength - 220, this.roadS + 320);
      }
      const gap = this.roadForwardDiff(this.roadS, this.pursuitS, road);

      if (this.pursuitDisabled) {
        // Disabled suspect slides cleanly onto the right shoulder & stops with hazards flashing
        const shoulderX = road.halfWidth - 1.35;
        this.pursuitLaneX = THREE.MathUtils.lerp(this.pursuitLaneX, shoulderX, Math.min(1, dt * 2.2));
        this.pursuitSpeedMs = THREE.MathUtils.lerp(this.pursuitSpeedMs, 0, Math.min(1, dt * 2.8));
        this.pursuitSpinVel *= Math.pow(0.08, dt);
        this.pursuitSpinYaw += this.pursuitSpinVel * dt;
        this.pursuitSpinYaw = THREE.MathUtils.lerp(this.pursuitSpinYaw, 0.22, Math.min(1, dt * 2.0));
      } else {
        // Active evasion & lane weaving
        this.pursuitLaneTimer -= dt;
        if (this.pursuitLaneTimer <= 0 && road.forwardLanesX.length > 1) {
          this.pursuitLaneTimer = 1.45 + Math.random() * 1.45;
          this.pursuitTargetLaneX = road.forwardLanesX[Math.floor(Math.random() * road.forwardLanesX.length)];
        }
        // Apply lateral skid impulse from PIT hit!
        this.pursuitLaneX += this.pursuitLatVel * dt;
        this.pursuitLatVel *= Math.pow(0.09, dt);
        this.pursuitLaneX = THREE.MathUtils.lerp(this.pursuitLaneX, this.pursuitTargetLaneX, Math.min(1, dt * 1.8));
        const minL = road.hasMedian ? 2.05 : -road.halfWidth + 1.45;
        const maxL = road.halfWidth - 1.25;
        if (this.pursuitLaneX < minL || this.pursuitLaneX > maxL) {
          this.pursuitLaneX = Math.max(minL, Math.min(maxL, this.pursuitLaneX));
          this.pursuitLatVel *= -0.3;
          // Hitting guardrail mid-spin deals extra damage!
          if (Math.abs(this.pursuitSpinVel) > 1.8) {
            this.pursuitIntegrity = Math.max(0, this.pursuitIntegrity - 10 * dt);
          }
        }

        // Spinout physics recovery
        this.pursuitSpinYaw += this.pursuitSpinVel * dt;
        this.pursuitSpinVel *= Math.pow(0.16, dt);
        if (Math.abs(this.pursuitSpinVel) < 0.8) {
          this.pursuitSpinYaw = THREE.MathUtils.lerp(this.pursuitSpinYaw, 0, Math.min(1, dt * 3.8));
        }

        // Dynamic speed: stays fast & evasive unless spun out or boxed in!
        const baseMaxMs = (road.kind === 'autobahn' ? 210 : 112) / 3.6;
        const clampedTop = Math.min(baseMaxMs, (this.car.topSpeedKmh * 0.91) / 3.6);
        const spinning = Math.abs(this.pursuitSpinYaw) > 0.35;
        let targetSpd = spinning ? clampedTop * 0.34 : clampedTop * (0.86 + 0.14 * (this.pursuitIntegrity / 100));
        // Mild rubber-banding only if extraordinarily far ahead so chase stays playable
        if (gap > 900) targetSpd *= 0.62;
        else if (gap > 350) targetSpd *= 0.84;
        else if (gap < -25) targetSpd = Math.min(clampedTop, Math.abs(this.speedMs) + 10);

        this.pursuitSpeedMs = THREE.MathUtils.lerp(this.pursuitSpeedMs, targetSpd, Math.min(1, dt * 2.0));
      }

      if (road.closed) {
        this.pursuitS = (((this.pursuitS + this.pursuitSpeedMs * dt) % road.totalLength) + road.totalLength) % road.totalLength;
      } else {
        this.pursuitS = Math.min(road.totalLength - 35, this.pursuitS + this.pursuitSpeedMs * dt);
        if (this.pursuitS >= road.totalLength - 42) this.pursuitSpeedMs *= 0.65;
      }

      road.sampleFrame(this.pursuitS, this.tmpTrfFrame);
      this.pursuitWorldX = this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * this.pursuitLaneX;
      this.pursuitWorldZ = this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * this.pursuitLaneX;
      this.pursuitBundle.group.position.set(this.pursuitWorldX, this.tmpTrfFrame.pos.y, this.pursuitWorldZ);
      this.pursuitBundle.group.rotation.y =
        Math.atan2(this.tmpTrfFrame.tangent.x, this.tmpTrfFrame.tangent.z) + this.pursuitSpinYaw;
      this.pursuitWheelAngle += this.pursuitSpeedMs * dt * 2.4;
      for (const w of this.pursuitBundle.wheels) w.rotation.x = this.pursuitWheelAngle;
      if (this.pursuitHazardMat) {
        this.pursuitHazardMat.color.setHex(
          Math.floor(this.elapsedTime * (this.pursuitDisabled ? 3.5 : 6)) % 2 === 0 ? 0xf59e0b : 0x3b2204
        );
      }

      const absGap = Math.abs(gap);
      const latDiff = this.laneX - this.pursuitLaneX;
      const absLat = Math.abs(latDiff);

      // Physical PIT / Ram contact check! (Player MUST actually hit/PIT or box the suspect!)
      if (!this.pursuitDisabled && this.pitCooldown <= 0 && absGap < 6.2 && absLat < 2.55) {
        const isRearQuarterPit = gap > 0.35 && absLat >= 0.72;
        const pitSide = latDiff >= 0 ? -1 : 1; // tap right rear quarter -> nose whips left/spin
        this.pitCooldown = 0.7;
        this.crashShake = Math.max(this.crashShake, isRearQuarterPit ? 0.65 : 0.78);
        this.crashFlash = Math.max(this.crashFlash, 0.35);
        this.crashLatVel += -pitSide * (isRearQuarterPit ? 2.4 : 3.2);
        this.crashYawVel += pitSide * (isRearQuarterPit ? 0.55 : 0.9);
        this.speedMs = Math.max(0, this.speedMs * (isRearQuarterPit ? 0.9 : 0.84));
        this.pursuitPitHits += 1;
        autobahnAudio.playCrash(isRearQuarterPit ? 0.68 : 0.82);

        if (isRearQuarterPit) {
          const dmg = 34 + Math.round(Math.random() * 8);
          this.pursuitIntegrity = Math.max(0, this.pursuitIntegrity - dmg);
          this.pursuitSpinVel = pitSide * (4.4 + Math.random() * 1.4);
          this.pursuitLatVel = -pitSide * 6.8;
          this.pursuitSpeedMs *= 0.56;
          this.setNotice(`PIT MANEUVER! Suspect spinning out (−${dmg}%)`, 'emergency', 2.4);
        } else {
          const dmg = 20 + Math.round(Math.random() * 6);
          this.pursuitIntegrity = Math.max(0, this.pursuitIntegrity - dmg);
          this.pursuitSpinVel = (pitSide) * 2.2;
          this.pursuitLatVel = -pitSide * 3.6;
          this.pursuitSpeedMs *= 0.72;
          this.setNotice(`RAM HIT (−${dmg}%) · Tap rear quarter for full PIT!`, 'emergency', 2.2);
        }

        if (this.pursuitIntegrity <= 0) {
          this.pursuitDisabled = true;
          this.pursuitArrestPct = 20;
          this.pursuitSpinVel = pitSide * 5.2;
          this.setNotice('SUSPECT DISABLED! Hold beside/behind to arrest!', 'cash', 3.4);
        }
      }

      // Arrest progression: ONLY fills when DISABLED (or physically pinned nose-to-nose/side-boxed < 6.5m!)
      if (this.pursuitDisabled) {
        if (absGap < 34 && Math.abs(this.speedMs) < 14) {
          this.pursuitArrestPct = Math.min(100, this.pursuitArrestPct + dt * 52);
        }
      } else if (absGap < 7.2 && absLat < 2.9 && this.pursuitSpeedMs < 24 && Math.abs(this.speedMs) < 28) {
        // Active close-quarters box-in maneuver slowly wears suspect down
        this.pursuitIntegrity = Math.max(0, this.pursuitIntegrity - dt * 14);
        if (this.pursuitIntegrity <= 0) {
          this.pursuitDisabled = true;
          this.pursuitArrestPct = 25;
          this.setNotice('SUSPECT BOXED IN! Hold close to arrest!', 'cash', 3.2);
        }
      }

      if (this.pursuitArrestPct >= 100) {
        const reward = this.pursuitReward;
        this.pursuitActive = false;
        this.pursuitBundle.group.visible = false;
        this.policeCall = null;
        this.policeStats.arrests += 1;
        this.policeStats.calls += 1;
        this.policeCallTimer = 6;
        this.awardCash(reward, `Suspect Apprehended (${this.pursuitPitHits} PITs)!`);
      } else if (absGap > 2400) {
        this.pursuitActive = false;
        this.pursuitBundle.group.visible = false;
        this.policeCall = null;
        this.policeCallTimer = 5;
        this.setNotice('Suspect escaped — standing by for dispatch', 'warning', 2.5);
      }
    }

    // 3. Dispatch accident/pileup/debris scene response
    if (
      this.policeCall &&
      this.policeCall.accepted &&
      (this.policeCall.kind === 'accident' || this.policeCall.kind === 'pileup' || this.policeCall.kind === 'debris')
    ) {
      const inc = this.policeCall.linkedIncident;
      if (inc && inc.active) {
        this.policeCall.roadId = inc.roadId;
        this.policeCall.s = inc.s;
        this.policeCall.worldX = inc.worldX;
        this.policeCall.worldZ = inc.worldZ;
        const dist = this.roadAbsDist(this.roadS, inc.s, road);
        if (inc.roadId === this.currentRoadId && dist < 56 && Math.abs(this.speedMs) < 18) {
          const reward = this.policeCall.rewardEur;
          this.policeCall = null;
          this.policeStats.calls += 1;
          this.policeCallTimer = 6;
          this.awardCash(reward, 'Scene Secured · Dispatch Clear!');
        }
      } else if (!inc || !inc.active) {
        this.policeCall = null;
        this.policeCallTimer = 4;
      }
    }

    // 4. Frequently issue fresh dispatch calls
    if (!this.policeCall && !this.pursuitActive) {
      this.policeCallTimer -= dt;
      if (this.policeCallTimer <= 0) {
        this.spawnPoliceCall();
        this.policeCallTimer = 8;
      }
    }
  }

  private trySpawnConvoy(): void {
    const slot = this.convoys[this.convoyCounter % this.convoys.length];
    this.convoyCounter++;
    if (!slot || slot.active) return;

    const road = this.currentRoad;
    if (road.forwardLanesX.length < 2) return; // convoys need >= 2 lanes

    const lanes = road.forwardLanesX;
    let spawnOffset = 0;
    if (slot.kind === 'vip-escort') {
      // Spawn behind or ahead so player sees the blue-light Staatskonvoi roll past!
      spawnOffset = Math.random() > 0.45 ? -160 : 280;
      slot.laneX = lanes[0]; // fast left lane
      slot.speedMs = road.kind === 'autobahn' ? 37 : 19;
    } else {
      spawnOffset = 310;
      slot.laneX = lanes[lanes.length - 1]; // slow right lane
      slot.speedMs = road.kind === 'autobahn' ? 16.5 : 12.5;
    }

    if (!road.closed && (this.roadS + spawnOffset < 80 || this.roadS + spawnOffset > road.totalLength - 260)) {
      return;
    }
    const targetS = road.closed
      ? (((this.roadS + spawnOffset) % road.totalLength) + road.totalLength) % road.totalLength
      : this.roadS + spawnOffset;

    slot.active = true;
    slot.roadId = road.id;
    slot.s = targetS;
    slot.rewardAwarded = false;
    for (const m of slot.members) m.bundle.group.visible = true;
  }

  private stepConvoys(dt: number): void {
    const flashPhase = Math.floor(this.elapsedTime * 7.8) % 2 === 0;
    const amberPhase = Math.floor(this.elapsedTime * 3.4) % 2 === 0;

    for (const c of this.convoys) {
      if (!c.active) continue;
      const road = this.world.roads[c.roadId];
      if (!road || (this.running && !this.paused && c.roadId !== this.currentRoadId)) {
        c.active = false;
        for (const m of c.members) m.bundle.group.visible = false;
        continue;
      }

      // Gently slow convoy if approaching a pileup on the same road
      let targetSpeed = c.speedMs;
      for (const inc of this.incidents) {
        if (!inc.active || inc.roadId !== c.roadId || inc.kind !== 'pileup') continue;
        const gap = this.roadForwardDiff(c.s, inc.s, road);
        if (gap > 0 && gap < 140) targetSpeed = Math.min(targetSpeed, 10);
      }

      if (road.closed) {
        c.s = (((c.s + targetSpeed * dt) % road.totalLength) + road.totalLength) % road.totalLength;
      } else {
        c.s += targetSpeed * dt;
        if (c.s > road.totalLength - 40) {
          c.active = false;
          for (const m of c.members) m.bundle.group.visible = false;
          continue;
        }
      }

      for (let i = 0; i < c.members.length; i++) {
        const m = c.members[i];
        const ms = road.closed
          ? (((c.s + m.offsetS) % road.totalLength) + road.totalLength) % road.totalLength
          : Math.max(0, Math.min(road.totalLength - 1, c.s + m.offsetS));
        road.sampleFrame(ms, this.tmpTrfFrame);
        const mx = this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * c.laneX;
        const mz = this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * c.laneX;
        m.bundle.group.position.set(mx, this.tmpTrfFrame.pos.y, mz);
        m.bundle.group.rotation.y = Math.atan2(this.tmpTrfFrame.tangent.x, this.tmpTrfFrame.tangent.z);
        if (m.offsetS === 0) {
          c.worldX = mx;
          c.worldZ = mz;
        }
        // Zero-PointLight additive strobe halos!
        if (m.bundle.strobeLeft && m.bundle.strobeRight) {
          m.bundle.strobeLeft.color.setHex(flashPhase ? 0x60a5fa : 0x0f172a);
          m.bundle.strobeRight.color.setHex(!flashPhase ? 0x38bdf8 : 0x0f172a);
          if (m.bundle.strobeHaloL) m.bundle.strobeHaloL.opacity = flashPhase ? 0.92 : 0;
          if (m.bundle.strobeHaloR) m.bundle.strobeHaloR.opacity = !flashPhase ? 0.92 : 0;
        }
        if (m.bundle.amberHaloMat) {
          m.bundle.amberHaloMat.opacity = amberPhase ? 0.92 : 0.08;
        }
      }

      if (!this.running || this.paused) continue;

      const forwardDiff = this.roadForwardDiff(this.roadS, c.s, road);
      // Recycle once far away
      if (forwardDiff < -240 || forwardDiff > 640) {
        c.active = false;
        for (const m of c.members) m.bundle.group.visible = false;
        continue;
      }

      // Rewards: yield right for VIP escort, or cleanly overtake slow oversize load!
      if (!c.rewardAwarded) {
        if (c.kind === 'vip-escort' && forwardDiff > 16 && forwardDiff < 48 && this.laneX >= road.forwardLanesX[road.forwardLanesX.length - 1] - 2.0) {
          c.rewardAwarded = true;
          this.awardCash(320, 'Yielded to VIP Escort!');
        } else if (c.kind === 'oversize' && forwardDiff < -18 && forwardDiff > -65 && this.speedMs > targetSpeed + 2) {
          c.rewardAwarded = true;
          this.awardCash(220, 'Safe Schwertransport Pass!');
        }
      }
    }

    if (this.running && !this.paused) {
      this.convoySpawnTimer -= dt;
      if (this.convoySpawnTimer <= 0 && !this.convoys.some((c) => c.active)) {
        this.trySpawnConvoy();
        this.convoySpawnTimer = 24 + Math.random() * 14;
      }
    }
  }

  private trySpawnIncidentAhead(minAheadM = 280, maxAheadM = 580, exactS?: number): RoadIncidentActor | null {
    const slot = this.incidents.find((inc) => !inc.active);
    if (!slot) return null;
    const road = this.currentRoad;
    const ahead = minAheadM + Math.random() * (maxAheadM - minAheadM);
    if (exactS === undefined && !road.closed && this.roadS + ahead > road.totalLength - 220) return null;

    const targetS =
      exactS !== undefined
        ? road.closed
          ? ((exactS % road.totalLength) + road.totalLength) % road.totalLength
          : Math.max(80, Math.min(road.totalLength - 200, exactS))
        : road.closed
          ? (this.roadS + ahead) % road.totalLength
          : this.roadS + ahead;

    if (exactS === undefined) {
      for (const other of this.incidents) {
        if (other.active && other.roadId === road.id && this.roadAbsDist(other.s, targetS, road) < 540) {
          return null;
        }
      }
      for (const ex of road.exits) {
        if (this.roadAbsDist(targetS, ex.commitS, road) < 190) return null;
      }
    }

    const pick = this.incidents[(this.incidentCounter++) % this.incidents.length];
    let targetSlot = !pick.active ? pick : slot;
    // Pileups require at least 3 lanes so 1 full bypass lane remains open!
    if (targetSlot.kind === 'pileup' && road.forwardLanesX.length < 3) {
      const alt = this.incidents.find((i) => !i.active && i.kind !== 'pileup');
      if (!alt) return null;
      targetSlot = alt;
    }

    const lanes = road.forwardLanesX;
    let laneX = lanes[lanes.length - 1];
    let openLaneX = lanes[0];
    let laneLabel = 'Right lane blocked';

    if (targetSlot.kind === 'pileup' && lanes.length >= 3) {
      const blockRightPair = Math.random() > 0.35;
      if (blockRightPair) {
        laneX = (lanes[1] + lanes[2]) * 0.5;
        openLaneX = lanes[0];
        laneLabel = 'STAU · Pass slowly in LEFT lane';
      } else {
        laneX = (lanes[0] + lanes[1]) * 0.5;
        openLaneX = lanes[2];
        laneLabel = 'STAU · Pass slowly in RIGHT lane';
      }
    } else if (lanes.length >= 3) {
      const laneIdx = targetSlot.kind === 'roadwork' ? 2 : Math.random() > 0.45 ? 2 : 1;
      laneX = lanes[laneIdx];
      openLaneX = laneIdx === 2 ? lanes[1] : lanes[0];
      laneLabel = laneIdx === 2 ? 'Right lane blocked' : 'Middle lane blocked';
    } else if (lanes.length === 2) {
      const laneIdx = Math.random() > 0.35 ? 1 : 0;
      laneX = lanes[laneIdx];
      openLaneX = lanes[1 - laneIdx];
      laneLabel = laneIdx === 1 ? 'Right lane blocked' : 'Left lane blocked';
    } else {
      laneX = lanes[0];
      openLaneX = -road.forwardLanesX[0];
      laneLabel = 'Pass carefully on left';
    }

    targetSlot.active = true;
    targetSlot.roadId = road.id;
    targetSlot.s = targetS;
    targetSlot.laneX = laneX;
    targetSlot.openLaneX = openLaneX;
    targetSlot.laneLabel = laneLabel;
    targetSlot.bypassAwarded = false;
    targetSlot.collided = false;

    road.sampleFrame(targetS, this.tmpTrfFrame);
    const wx = this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * laneX;
    const wz = this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * laneX;
    targetSlot.worldX = wx;
    targetSlot.worldZ = wz;
    targetSlot.group.position.set(wx, this.tmpTrfFrame.pos.y, wz);
    targetSlot.group.rotation.y = Math.atan2(this.tmpTrfFrame.tangent.x, this.tmpTrfFrame.tangent.z);
    targetSlot.group.visible = true;
    return targetSlot;
  }

  private stepIncidents(dt: number): void {
    const flashOn = Math.floor(this.elapsedTime * 2.8) % 2 === 0;
    const strobePhase = Math.floor(this.elapsedTime * 7.5) % 2 === 0;

    let activeOnRoad = 0;
    for (const inc of this.incidents) {
      if (!inc.active) continue;
      if (inc.roadId === this.currentRoadId) activeOnRoad++;

      inc.hazardMat.color.setHex(flashOn ? 0xf59e0b : 0x3b2204);
      if (inc.strobeHaloL) inc.strobeHaloL.opacity = strobePhase ? 0.92 : 0;
      if (inc.strobeHaloR) inc.strobeHaloR.opacity = !strobePhase ? 0.92 : 0;
      if (inc.strobeHalo2L) inc.strobeHalo2L.opacity = !strobePhase ? 0.92 : 0;
      if (inc.strobeHalo2R) inc.strobeHalo2R.opacity = strobePhase ? 0.92 : 0;

      if (!this.running || this.paused) continue;
      if (inc.roadId !== this.currentRoadId) {
        inc.active = false;
        inc.group.visible = false;
        continue;
      }

      const forwardDiff = this.roadForwardDiff(this.roadS, inc.s, this.currentRoad);
      if (forwardDiff < -180) {
        inc.active = false;
        inc.group.visible = false;
        continue;
      }

      if (!inc.bypassAwarded && !inc.collided && forwardDiff < -24 && forwardDiff > -75) {
        inc.bypassAwarded = true;
        if (inc.kind === 'pileup') {
          this.awardCash(400, 'Safe Pileup Bypass!');
        } else if (inc.kind === 'accident') {
          this.awardCash(180, 'Safe Unfall Bypass');
        } else if (inc.kind === 'roadwork') {
          this.awardCash(180, 'Clean Baustelle Pass');
        } else {
          this.awardCash(180, 'Safe Breakdown Pass');
        }
      }

      if (
        !inc.collided &&
        this.crashCooldown <= 0 &&
        Math.abs(forwardDiff) < inc.halfLength &&
        Math.abs(this.laneX - inc.laneX) < inc.halfWidth + 0.65
      ) {
        inc.collided = true;
        const impactSpd = Math.abs(this.speedMs);
        const sev = Math.max(0.35, Math.min(1.0, impactSpd / 45));
        this.crashCooldown = 0.72;
        this.crashShake = Math.max(this.crashShake, inc.kind === 'pileup' ? 1.35 * sev + 0.45 : 1.05 * sev + 0.35);
        this.crashFlash = Math.max(this.crashFlash, 0.55 + sev * 0.45);
        this.smoothTimer = 0;
        const pushDir = this.laneX >= inc.openLaneX ? 1 : -1;
        this.crashLatVel += pushDir * (4.2 + sev * 5.8);
        this.crashYawVel += pushDir * (1.2 + sev * 2.2);
        this.pitchBounce = Math.max(-0.07, this.pitchBounce - 0.048 * sev);
        this.rollTilt = THREE.MathUtils.clamp(-pushDir * 0.065 * sev, -0.09, 0.09);
        this.speedMs = Math.max(0, this.speedMs * (inc.kind === 'pileup' ? 0.16 : 0.25));
        const dmg = Math.round((inc.kind === 'pileup' ? 28 : 18) * (0.55 + sev * 0.75));
        this.vehicleHealthPct = Math.max(0, this.vehicleHealthPct - dmg);
        autobahnAudio.playCrash(Math.min(1, sev + 0.25));
        this.setNotice(
          inc.kind === 'pileup'
            ? `HARD PILEUP CRASH (−${dmg}%)! Watch for STAU!`
            : `INCIDENT CRASH (−${dmg}%)! Change lanes early.`,
          'warning',
          2.8
        );
      }
    }

    if (this.running && !this.paused) {
      this.incidentSpawnTimer -= dt;
      if (this.incidentSpawnTimer <= 0 && activeOnRoad < 2) {
        this.trySpawnIncidentAhead(320, 620);
        this.incidentSpawnTimer = 15 + Math.random() * 10;
      }
    }
  }

  private spawnTraffic(): void {
    const kinds: TrafficVehicleKind[] = ['sedan', 'coupe', 'hatchback', 'suv', 'sedan', 'van', 'truck', 'coupe', 'hatchback'];
    let fwdCounter = 0;
    let oncCounter = 0;

    for (const plan of ROAD_TRAFFIC_PLAN) {
      const road = this.world.roads[plan.roadId];
      if (!road) continue;
      const isAutobahn = road.kind === 'autobahn';
      const fwdSpacing = road.totalLength / Math.max(1, plan.fwd);
      const oncSpacing = road.totalLength / Math.max(1, plan.onc);

      for (let i = 0; i < plan.fwd; i++) {
        const rawKind = kinds[(i + fwdCounter) % kinds.length];
        const kind: TrafficVehicleKind = !isAutobahn && rawKind === 'truck' ? 'van' : rawKind;
        const laneCount = road.forwardLanesX.length;
        const laneIdx = kind === 'truck' || kind === 'van' ? laneCount - 1 : i % laneCount;
        const laneX = road.forwardLanesX[laneIdx];
        const speedFrac = laneCount > 1 ? 1 - laneIdx / (laneCount - 1) : 0.6;
        const baseKmh = plan.baseKmh[0] + (plan.baseKmh[1] - plan.baseKmh[0]) * (0.25 + 0.75 * speedFrac) + (i % 3) * 4;
        const color = CIVILIAN_COLORS[(fwdCounter + i) % CIVILIAN_COLORS.length];
        const bundle = buildTrafficVehicle(kind, color);
        this.scene.add(bundle.group);
        const startOffset = isAutobahn && i < 12 ? 38 + i * 32 : 90 + i * fwdSpacing;
        this.traffic.push({
          bundle,
          kind,
          roadId: plan.roadId,
          enabled: true,
          emergency: false,
          mass: getVehicleMass(kind),
          s: isAutobahn ? (this.roadS + startOffset) % road.totalLength : Math.min(road.totalLength - 40, startOffset),
          laneX,
          baseLaneX: laneX,
          dir: 1,
          speedMs: baseKmh / 3.6,
          cruiseSpeedMs: baseKmh / 3.6,
          latVel: 0,
          spinYaw: 0,
          spinVel: 0,
          wreckedTimer: 0,
          impactCooldown: 0,
          braking: false,
          overtakenByPlayer: false,
          yieldAwarded: false,
          wheelAngle: 0,
          civilianIndex: fwdCounter++,
        });
      }

      for (let i = 0; i < plan.onc; i++) {
        const rawKind = kinds[(i + oncCounter + 2) % kinds.length];
        const kind: TrafficVehicleKind = !isAutobahn && rawKind === 'truck' ? 'suv' : rawKind;
        const laneCount = road.oncomingLanesX.length;
        const laneIdx = kind === 'truck' ? laneCount - 1 : i % laneCount;
        const laneX = road.oncomingLanesX[laneIdx];
        const baseKmh = plan.baseKmh[0] + (plan.baseKmh[1] - plan.baseKmh[0]) * 0.6 + (i % 3) * 5;
        const color = CIVILIAN_COLORS[(oncCounter + i + 4) % CIVILIAN_COLORS.length];
        const bundle = buildTrafficVehicle(kind, color);
        this.scene.add(bundle.group);
        const startOffset = isAutobahn && i < 8 ? 60 + i * 44 : 120 + i * oncSpacing;
        this.traffic.push({
          bundle,
          kind,
          roadId: plan.roadId,
          enabled: true,
          emergency: false,
          mass: getVehicleMass(kind),
          s: isAutobahn ? (this.roadS + startOffset) % road.totalLength : Math.min(road.totalLength - 40, startOffset),
          laneX,
          baseLaneX: laneX,
          dir: -1,
          speedMs: baseKmh / 3.6,
          cruiseSpeedMs: baseKmh / 3.6,
          latVel: 0,
          spinYaw: 0,
          spinVel: 0,
          wreckedTimer: 0,
          impactCooldown: 0,
          braking: false,
          overtakenByPlayer: true,
          yieldAwarded: true,
          wheelAngle: 0,
          civilianIndex: oncCounter++,
        });
      }
    }

    this.totalFwdCivilian = fwdCounter;
    this.totalOncCivilian = oncCounter;

    // 6 Active German Emergency Vehicles on A8 Autobahn
    const a8 = this.world.roads['a8-main'];
    const emFleet: { kind: TrafficVehicleKind; offset: number; kmh: number }[] = [
      { kind: 'polizei', offset: -210, kmh: 198 },
      { kind: 'ambulance', offset: 1120, kmh: 164 },
      { kind: 'firetruck', offset: 2680, kmh: 140 },
      { kind: 'polizei', offset: 4250, kmh: 192 },
      { kind: 'ambulance', offset: 6050, kmh: 168 },
      { kind: 'polizei', offset: 7900, kmh: 196 },
    ];
    for (const em of emFleet) {
      const bundle = buildTrafficVehicle(em.kind);
      this.scene.add(bundle.group);
      this.traffic.push({
        bundle,
        kind: em.kind,
        roadId: 'a8-main',
        enabled: true,
        emergency: true,
        mass: getVehicleMass(em.kind),
        s: (((this.roadS + em.offset) % a8.totalLength) + a8.totalLength) % a8.totalLength,
        laneX: a8.forwardLanesX[0],
        baseLaneX: a8.forwardLanesX[0],
        dir: 1,
        speedMs: em.kmh / 3.6,
        cruiseSpeedMs: em.kmh / 3.6,
        latVel: 0,
        spinYaw: 0,
        spinVel: 0,
        wreckedTimer: 0,
        impactCooldown: 0,
        braking: false,
        overtakenByPlayer: true,
        yieldAwarded: false,
        wheelAngle: 0,
        civilianIndex: -1,
      });
    }

    this.applyTrafficVisibility();
  }

  private applyTrafficVisibility(): void {
    const frac = this.trafficDensity / 100;
    const emEnabled = this.trafficDensity >= 10;
    const fwdActive = Math.round(frac * this.totalFwdCivilian);
    const oncActive = Math.round(frac * this.totalOncCivilian);
    for (const actor of this.traffic) {
      if (actor.emergency) {
        actor.enabled = emEnabled;
        if (!emEnabled) {
          actor.bundle.group.visible = false;
          if (actor.bundle.strobeHaloL) actor.bundle.strobeHaloL.opacity = 0;
          if (actor.bundle.strobeHaloR) actor.bundle.strobeHaloR.opacity = 0;
        }
      } else if (actor.dir === 1) {
        const hash = ((actor.civilianIndex * 17) % Math.max(1, this.totalFwdCivilian));
        actor.enabled = hash < fwdActive;
        if (!actor.enabled) actor.bundle.group.visible = false;
      } else {
        const hash = ((actor.civilianIndex * 13) % Math.max(1, this.totalOncCivilian));
        actor.enabled = hash < oncActive;
        if (!actor.enabled) actor.bundle.group.visible = false;
      }
    }
  }

  private seedQuests(): void {
    this.quests = [];
    this.quests.push(this.createQuest('overtakes'));
    this.quests.push(this.createQuest('speed-trap'));
    this.quests.push(this.createQuest('emergency-yield'));
    this.activeQuestId = this.quests[0]?.id ?? null;
  }

  private createQuest(kind: AutobahnQuest['kind']): AutobahnQuest {
    const id = `q-${this.questCounter++}`;
    if (kind === 'overtakes') {
      return {
        id,
        kind,
        title: 'Autobahn Sprinter',
        description: 'Cleanly overtake 6 traffic vehicles without hitting anyone.',
        rewardEur: 1200,
        progress: 0,
        target: 6,
        timeRemainingSec: null,
      };
    }
    if (kind === 'speed-trap') {
      const targetSpeed = Math.min(this.car.topSpeedKmh - 12, Math.max(150, 175 + (this.questCounter % 3) * 20));
      return {
        id,
        kind,
        title: 'Blitzer Dare',
        description: `Trigger any radar gantry at ${Math.round(targetSpeed)} km/h or faster.`,
        rewardEur: 1450,
        progress: 0,
        target: 1,
        timeRemainingSec: null,
        targetSpeedKmh: Math.round(targetSpeed),
      };
    }
    if (kind === 'checkpoint') {
      const targetRoadS = (this.roadS + 1450) % this.world.totalLength;
      return {
        id,
        kind,
        title: 'Express Courier',
        description: 'Reach the next highway checkpoint before time runs out.',
        rewardEur: 1850,
        progress: 0,
        target: 1,
        timeRemainingSec: 52,
        targetRoadS,
      };
    }
    if (kind === 'smooth-vip') {
      return {
        id,
        kind,
        title: 'VIP Chauffeur',
        description: 'Cruise above 110 km/h smoothly for 20s without any bump.',
        rewardEur: 1350,
        progress: 0,
        target: 20,
        timeRemainingSec: null,
      };
    }
    return {
      id,
      kind: 'emergency-yield',
      title: 'Rettungsgasse Hero',
      description: 'Move to the right lane to let an emergency vehicle pass.',
      rewardEur: 950,
      progress: 0,
      target: 1,
      timeRemainingSec: null,
    };
  }

  private completeQuest(q: AutobahnQuest): void {
    this.awardCash(q.rewardEur, `${q.title} complete!`);
    this.callbacks.onQuestComplete(q);
    const pool: AutobahnQuest['kind'][] = ['checkpoint', 'overtakes', 'speed-trap', 'smooth-vip', 'emergency-yield'];
    const used = new Set(this.quests.filter((x) => x.id !== q.id).map((x) => x.kind));
    const nextKind = pool.find((k) => !used.has(k)) ?? pool[Math.floor(Math.random() * pool.length)];
    const replacement = this.createQuest(nextKind);
    this.quests = this.quests.map((x) => (x.id === q.id ? replacement : x));
    if (this.activeQuestId === q.id) {
      this.activeQuestId = replacement.id;
    }
  }

  private awardCash(amountEur: number, label: string): void {
    this.cashEur += amountEur;
    this.setNotice(`+€${Math.round(amountEur)} · ${label}`, 'cash', 3.4);
    autobahnAudio.playCash();
    this.callbacks.onCashEarned(amountEur, label);
  }

  private setNotice(text: string, tone: 'info' | 'cash' | 'warning' | 'emergency', sec = 2.8): void {
    this.noticeText = text;
    this.noticeTone = tone;
    this.noticeTimer = sec;
  }

  public startDriving(): void {
    autobahnAudio.unlock();
    this.running = true;
    this.paused = false;
    this.lastFrameMs = performance.now();
    this.setNotice('Welcome to A8 München – Salzburg · Drive safely!', 'info', 3.2);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public getMinimapData(): MinimapStaticData {
    return this.world.minimapData;
  }

  public takePendingExit(): void {
    if (!this.pendingExitDef || this.exitCooldown > 0) return;
    if (this.activeExitPrompt && this.activeExitPrompt.distanceM <= 180) {
      this.enterExitRoad(this.pendingExitDef);
    }
  }

  private enterExitRoad(exit: RoadExitDef): void {
    const target = this.world.roads[exit.targetRoadId];
    if (!target) return;
    this.currentRoadId = exit.targetRoadId;
    this.roadS = 8;
    const rightLane = target.forwardLanesX[target.forwardLanesX.length - 1] ?? 2.6;
    this.laneX = rightLane;
    this.headingOffsetRad = -0.14;
    this.steerAngleRad *= 0.35;
    this.turnSignal = 0;
    this.activeExitPrompt = null;
    this.pendingExitDef = null;
    this.exitCooldown = 2.4;
    this.setNotice(`Ausfahrt ${exit.routeBadge} · Entered ${target.name}`, 'info', 3.0);
  }

  public resetPosition(): void {
    this.currentRoadId = 'a8-main';
    this.roadS = this.world.roads['a8-main'].totalLength * 0.015;
    this.laneX = 6.75;
    this.speedMs = 0;
    this.steerAngleRad = 0;
    this.headingOffsetRad = 0;
    this.lateralG = 0;
    this.crashLatVel = 0;
    this.crashYawVel = 0;
    this.crashFlash = 0;
    this.crashShake = 0;
    this.vehicleHealthPct = 100;
    this.revBlip = 0;
    this.shiftCutTimer = 0;
    this.shiftHint = null;
    this.gear = 1;
    this.fuelPct = 100;
    this.lookYaw = 0;
    this.activeExitPrompt = null;
    this.pendingExitDef = null;
    this.setNotice('Reset & repaired at A8 München start', 'info', 2.2);
  }

  public repairVehicle(): void {
    this.vehicleHealthPct = 100;
    this.crashLatVel = 0;
    this.crashYawVel = 0;
    this.crashFlash = 0;
    this.crashShake = 0;
    this.setNotice('ADAC Roadside Repair · Car restored to 100%', 'cash', 2.4);
    autobahnAudio.playCash();
  }

  public setCar(carId: string): void {
    this.car = getAutobahnCar(carId);
    this.cockpit.applyCarSpec(this.car);
    autobahnAudio.setEngineVoice(this.car.engineVoice);
    this.gear = Math.min(this.gear, this.car.gears);
    if (this.gear < -1) this.gear = 1;
    this.setNotice(`Switched to ${this.car.name}`, 'info', 2.4);
  }

  public setCashEur(cash: number): void {
    this.cashEur = cash;
  }

  public setShiftingMode(mode: AutobahnShiftingMode): void {
    this.shiftingMode = mode;
    if (mode === 'auto' && this.gear === 0) this.gear = 1;
    if (mode === 'auto') this.shiftHint = null;
    this.setNotice(
      mode === 'manual' ? 'Manual Shifting (E/Shift Up · Q/Ctrl Down)' : 'Automatic Transmission Engaged',
      'info',
      2.6
    );
  }

  public shiftUp(): void {
    if (this.shiftingMode !== 'manual') {
      this.setShiftingMode('manual');
    }
    if (this.gear < this.car.gears) {
      this.gear = this.gear === -1 ? 0 : this.gear + 1;
      if (this.gear >= 2 && this.speedMs > 5) {
        this.shiftCutTimer = 0.105;
        this.pitchBounce = Math.max(-0.045, this.pitchBounce - 0.014);
      }
      this.paddleKickR = 1;
      autobahnAudio.playShift('up');
    }
  }

  public shiftDown(): void {
    if (this.shiftingMode !== 'manual') {
      this.setShiftingMode('manual');
    }
    if (this.gear > -1) {
      this.gear -= 1;
      if (this.gear >= 1 && this.speedMs > 6) {
        this.revBlip = 1; // crisp rev-match throttle blip
      }
      this.paddleKickL = 1;
      autobahnAudio.playShift('down');
    }
  }

  public setTimeOfDay(tod: AutobahnTimeOfDay): void {
    this.timeOfDay = tod;
    this.applyTimeOfDay(tod);
  }

  public setRadioStation(station: AutobahnRadioStationId): void {
    this.radioStation = station;
    autobahnAudio.unlock();
    autobahnAudio.setRadioStation(station);
  }

  public setRadioVolume(vol: number): void {
    autobahnAudio.setRadioVolume(vol);
  }

  public toggleHeadlights(): void {
    this.headlights = !this.headlights;
    this.setNotice(this.headlights ? 'Headlights ON' : 'Headlights OFF', 'info', 1.6);
  }

  public toggleTurnSignal(dir: -1 | 1): void {
    this.turnSignal = this.turnSignal === dir ? 0 : dir;
  }

  public honkHorn(): void {
    autobahnAudio.unlock();
    autobahnAudio.playHorn();
  }

  public setTrafficDensity(density: number): void {
    this.trafficDensity = Math.max(0, Math.min(100, Math.round(density)));
    this.applyTrafficVisibility();
  }

  public selectQuest(questId: string): void {
    this.activeQuestId = questId;
  }

  public setTouchControl(key: 'left' | 'right' | 'gas' | 'brake', pressed: boolean): void {
    this.touchControls[key] = pressed;
  }

  public setAnalogSteer(value: number | null): void {
    if (value === null || !Number.isFinite(value)) {
      this.analogSteer = null;
      return;
    }
    this.analogSteer = Math.max(-1, Math.min(1, value));
  }

  public setGraphicsQuality(quality: AutobahnGraphicsQuality): void {
    this.graphicsQuality = quality;
    this.applyGraphicsQuality();
    const label = quality === 'auto' ? 'Auto' : quality[0].toUpperCase() + quality.slice(1);
    this.setNotice(`Graphics: ${label}`, 'info', 1.6);
  }

  private applyTimeOfDay(tod: AutobahnTimeOfDay): void {
    const p = TIME_PRESETS[tod];
    const fogMult = this.effectiveLowEnd ? 1.38 : 1.0;
    this.scene.background = new THREE.Color(p.skyHex);
    this.scene.fog = new THREE.FogExp2(p.fogHex, p.fogDensity * fogMult);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiInt;
    this.sunLight.color.setHex(p.sunHex);
    this.sunLight.intensity = p.sunInt;
    const elevRad = (p.sunElev * Math.PI) / 180;
    this.sunDirOffset.set(
      Math.cos(elevRad) * 185,
      Math.sin(elevRad) * 210,
      -125
    );
    this.sunLight.position.copy(this.sunDirOffset);
    this.lastSunAnchor.set(99999, 0, 99999);
    this.renderer.toneMappingExposure = p.exposure;
    for (const m of this.world.streetLampMats) {
      m.emissiveIntensity = p.lampInt;
    }
    for (const m of this.world.houseWindowMats) {
      m.emissiveIntensity = tod === 'night' || tod === 'dusk' ? 0.28 : 0.03;
    }
    this.headlights = p.headlightAuto;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(200, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    if (!this.running || this.paused) {
      if (code === 'Escape' && this.running) this.paused = false;
      return;
    }
    this.keys.add(code);
    if (e.repeat) return;

    if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') this.shiftUp();
    else if (code === 'KeyQ' || code === 'ControlLeft') this.shiftDown();
    else if (code === 'KeyT') this.setShiftingMode(this.shiftingMode === 'auto' ? 'manual' : 'auto');
    else if (code === 'KeyL') this.toggleHeadlights();
    else if (code === 'KeyH') autobahnAudio.playHorn();
    else if (code === 'KeyZ' || code === 'BracketLeft') this.turnSignal = this.turnSignal === -1 ? 0 : -1;
    else if (code === 'KeyX' || code === 'BracketRight') this.turnSignal = this.turnSignal === 1 ? 0 : 1;
    else if (code === 'KeyU') {
      if (this.policeMode) this.togglePoliceLights();
      else this.togglePoliceMode();
    }
    else if (code === 'KeyG') this.triggerPullOver();
    else if (code === 'KeyN') this.requestPoliceCall();
    else if (code === 'Enter') this.takePendingExit();
    else if (code === 'KeyP' || code === 'Escape') this.paused = !this.paused;
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.draggingLook = true;
    this.lastDragX = e.clientX;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.draggingLook) return;
    const dx = e.clientX - this.lastDragX;
    this.lastDragX = e.clientX;
    this.lookYaw = Math.max(-0.9, Math.min(0.9, this.lookYaw - dx * 0.0045));
  };

  private handlePointerUp = (): void => {
    this.draggingLook = false;
  };

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      this.step(dt);
      this.renderer.render(this.scene, this.camera);

      if (nowMs - this.lastHudMs >= this.hudIntervalMs) {
        this.lastHudMs = nowMs;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.timeoutId = window.setTimeout(() => tick(performance.now()), 16);
    } else {
      this.rafId = window.requestAnimationFrame(tick);
    }
  }

  private scheduleAfterDraw(cb: (t: number) => void): void {
    const gl2 = this.gl as WebGL2RenderingContext;
    if (typeof gl2.fenceSync === 'function') {
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl2.deleteSync(sync);
          return;
        }
        if (!sync || gl2.getSyncParameter(sync, gl2.SYNC_STATUS) === gl2.SIGNALED) {
          if (sync) gl2.deleteSync(sync);
          this.timeoutId = window.setTimeout(() => cb(performance.now()), 12);
        } else {
          this.timeoutId = window.setTimeout(poll, 5);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
    } else {
      this.timeoutId = window.setTimeout(() => cb(performance.now()), 48);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  private step(dt: number): void {
    this.elapsedTime += dt;

    // Spin wind turbines even behind title overlay
    for (let i = 0; i < this.world.turbineRotors.length; i++) {
      this.world.turbineRotors[i].rotation.z -= dt * (0.45 + (i % 3) * 0.08);
    }

    // Fade speed trap flashes
    for (const trap of this.world.speedTraps) {
      const mat = trap.flashMesh.material as THREE.MeshBasicMaterial;
      if (mat.opacity > 0.15) mat.opacity = Math.max(0.15, mat.opacity - dt * 2.4);
    }

    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.noticeText = null;
    }
    if (this.crashCooldown > 0) this.crashCooldown -= dt;
    if (this.trapCooldown > 0) this.trapCooldown -= dt;
    if (this.exitCooldown > 0) this.exitCooldown -= dt;
    if (this.kickdownCooldown > 0) this.kickdownCooldown -= dt;
    if (this.crashShake > 0) this.crashShake = Math.max(0, this.crashShake - dt * 2.5);
    if (this.crashFlash > 0) this.crashFlash = Math.max(0, this.crashFlash - dt * 2.9);

    // Blinker relay
    if (this.turnSignal !== 0) {
      this.blinkTimer += dt;
      if (this.blinkTimer >= 0.42) {
        this.blinkTimer = 0;
        this.blinkOn = !this.blinkOn;
        if (this.running && !this.paused) autobahnAudio.playBlinker(this.blinkOn);
      }
    } else {
      this.blinkOn = false;
    }

    // Center freelook gently when not dragging
    if (!this.draggingLook) {
      this.lookYaw *= Math.pow(0.08, dt);
    }

    const road = this.currentRoad;

    if (this.running && !this.paused) {
      this.stepPlayerPhysics(dt);
    } else if (!this.running) {
      // Gentle scenic live preview cruise along A8 behind the start overlay
      this.roadS = (this.roadS + 14 * dt) % road.totalLength;
      this.speedMs = 14;
      this.rpm = 2100;
      this.gear = 3;
    }

    this.positionCamera(dt);
    const closestEmergencyProx = this.stepTraffic(dt);
    this.stepIncidents(dt);
    this.stepConvoys(dt);
    this.stepPoliceDuty(dt);
    this.updatePlayerLights();

    // Follow player with directional shadow frustum & heavily throttle shadow updates for max FPS!
    if (this.sunLight.castShadow) {
      this.shadowFrameCounter++;
      const dx = this.camera.position.x - this.lastSunAnchor.x;
      const dz = this.camera.position.z - this.lastSunAnchor.z;
      const movedFar = dx * dx + dz * dz > 26 * 26;
      if (movedFar) {
        this.lastSunAnchor.set(this.camera.position.x, 0, this.camera.position.z);
        this.sunLight.target.position.set(this.camera.position.x, 0, this.camera.position.z);
        this.sunLight.position.set(
          this.camera.position.x + this.sunDirOffset.x,
          this.sunDirOffset.y,
          this.camera.position.z + this.sunDirOffset.z
        );
      }
      if (movedFar || this.shadowFrameCounter % 6 === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    // Update cockpit animations & shift paddles
    const wheelVisual = THREE.MathUtils.clamp(this.steerAngleRad / 0.24, -1, 1);
    this.cockpit.steeringWheel.rotation.z = THREE.MathUtils.lerp(
      this.cockpit.steeringWheel.rotation.z,
      -wheelVisual * 0.88,
      Math.min(1, dt * 16)
    );
    this.paddleKickL = Math.max(0, this.paddleKickL - dt * 8.5);
    this.paddleKickR = Math.max(0, this.paddleKickR - dt * 8.5);
    this.cockpit.paddleLeft.position.z = this.paddleBaseZL + this.paddleKickL * 0.018;
    this.cockpit.paddleRight.position.z = this.paddleBaseZR + this.paddleKickR * 0.018;

    const leverTargetX = this.gear === -1 ? -0.028 : this.gear <= 2 ? -0.018 : this.gear <= 4 ? 0 : 0.022;
    const leverTargetZ = this.gear === 0 ? 0 : this.gear % 2 === 1 ? -0.036 : 0.036;
    this.cockpit.gearLever.rotation.x = THREE.MathUtils.lerp(
      this.cockpit.gearLever.rotation.x,
      leverTargetZ * 8.5,
      Math.min(1, dt * 12)
    );
    this.cockpit.gearLever.rotation.z = THREE.MathUtils.lerp(
      this.cockpit.gearLever.rotation.z,
      -leverTargetX * 7.5,
      Math.min(1, dt * 12)
    );

    const speedKmh = Math.abs(this.speedMs) * 3.6;
    const nowMs = performance.now();
    if (nowMs - this.lastClusterMs >= this.clusterIntervalMs) {
      this.lastClusterMs = nowMs;
      const activeRoad = this.currentRoad;
      this.cockpit.updateCluster({
        speedKmh,
        rpm: this.rpm,
        redlineRpm: this.car.redlineRpm,
        gear: this.gear,
        mode: this.shiftingMode,
        shiftHint: this.shiftHint,
        fuelPct: this.fuelPct,
        headlights: this.headlights,
        turnSignal: this.turnSignal,
        blinkOn: this.blinkOn,
        minIntervalMs: this.effectiveLowEnd ? 115 : 70,
      });

      const activeQ = this.quests.find((q) => q.id === this.activeQuestId) ?? null;
      const region = activeRoad.regionAtS(this.roadS);
      this.cockpit.updateRadio({
        stationId: this.radioStation,
        cashEur: this.cashEur,
        regionName: AUTOBAHN_REGION_LABELS[region].name,
        routeBadge: activeRoad.routeBadge,
        speedLimitKmh: activeRoad.speedLimitKmh,
        questLabel: activeQ ? `${activeQ.title} (${Math.round(activeQ.progress)}/${activeQ.target})` : null,
        time: this.elapsedTime,
        minIntervalMs: this.effectiveLowEnd ? 420 : 290,
      });
    }

    const throttle = this.getThrottle();
    autobahnAudio.updateTelemetry({
      rpm: this.rpm,
      redline: this.car.redlineRpm,
      throttle: this.shiftCutTimer > 0 ? 0.15 : throttle,
      speedKmh,
      active: this.running && !this.paused,
      emergencyProximity: closestEmergencyProx,
      playerSirenActive: this.policeMode && this.policeSirenOn,
      playerPursuitYelp: this.pursuitActive,
      dt,
    });
  }

  private getThrottle(): number {
    if (this.touchControls.gas || this.keys.has('KeyW') || this.keys.has('ArrowUp')) return 1;
    return 0;
  }

  private getBrake(): number {
    if (this.touchControls.brake || this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space')) return 1;
    return 0;
  }

  private getSteerInput(): number {
    if (this.analogSteer !== null) return this.analogSteer;
    const left = this.touchControls.left || this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.touchControls.right || this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  private stepPlayerPhysics(dt: number): void {
    const throttle = this.getThrottle();
    const brake = this.getBrake();
    const steer = this.getSteerInput();

    const healthFactor = this.vehicleHealthPct < 20 ? 0.58 : this.vehicleHealthPct < 45 ? 0.82 : 1.0;
    const maxMs = (this.car.topSpeedKmh / 3.6) * healthFactor;
    const speedKmh = Math.abs(this.speedMs) * 3.6;
    const outOfFuel = this.fuelPct <= 0.1;

    const road = this.currentRoad;

    // Automatic transmission shift schedule (crisp sport-tuned + full-throttle kickdown!)
    if (this.shiftingMode === 'auto') {
      if (this.speedMs <= 0.35 && brake > 0 && throttle === 0) {
        this.gear = -1;
      } else if (this.gear === -1 && throttle > 0 && this.speedMs >= -0.8) {
        this.gear = 1;
      }
      if (this.gear >= 1) {
        const gearTopMs = (maxMs * (this.gear / this.car.gears)) * 0.96;
        const gearFloorMs = this.gear > 1 ? (maxMs * ((this.gear - 1) / this.car.gears)) * 0.72 : 0;
        const gMaxMs = (maxMs * (this.gear / this.car.gears)) * 1.05;
        const ratioFrac = Math.abs(this.speedMs) / Math.max(5.5, gMaxMs);
        if (this.gear < this.car.gears && this.speedMs > gearTopMs) {
          this.gear += 1;
          this.shiftCutTimer = 0.065;
          this.paddleKickR = 1;
          this.pitchBounce = Math.max(-0.045, this.pitchBounce - 0.01);
          autobahnAudio.playShift('up');
        } else if (
          throttle > 0.9 &&
          brake === 0 &&
          this.gear >= 3 &&
          ratioFrac < 0.56 &&
          this.kickdownCooldown <= 0
        ) {
          this.gear -= 1;
          this.revBlip = 1.0;
          this.paddleKickL = 1;
          this.kickdownCooldown = 0.9;
          autobahnAudio.playShift('kickdown');
        } else if (this.gear > 1 && this.speedMs < gearFloorMs) {
          this.gear -= 1;
          this.revBlip = 0.72;
          this.paddleKickL = 1;
          autobahnAudio.playShift('down');
        }
      }
    }

    if (this.shiftCutTimer > 0) {
      this.shiftCutTimer = Math.max(0, this.shiftCutTimer - dt);
    }

    // Calibrated powertrain torque curve & speed-matched drag:
    // Guarantees strong continuous acceleration through 4th, 5th, 6th, and 7th gear!
    let accel = 0;
    const effectiveThrottle = outOfFuel ? 0.18 : throttle;
    const shiftCutFactor = this.shiftCutTimer > 0 ? 0.34 : 1;
    const firstRatio = this.car.gearRatios[0] ?? 3.5;
    const topRatio = this.car.gearRatios[this.car.gears - 1] ?? 0.75;
    const speedFrac = Math.min(1.06, Math.abs(this.speedMs) / Math.max(10, maxMs));

    if (this.gear === -1) {
      if (brake > 0) accel = -8.5;
      else if (throttle > 0) accel = 13.5;
    } else if (this.gear === 0) {
      accel = 0;
    } else {
      const ratio = this.car.gearRatios[this.gear - 1] ?? 1;
      const maxGearSpeedMs = (maxMs * (this.gear / this.car.gears)) * 1.1;
      const gearFrac = Math.max(0, this.speedMs / Math.max(5, maxGearSpeedMs));
      const revLimiter = this.shiftingMode === 'manual' && gearFrac > 1.02 ? 0.15 : 1;
      const gearPull = Math.pow(ratio / firstRatio, 0.44);
      const bandBoost = 0.86 + 0.3 * Math.sin(Math.min(1, gearFrac) * Math.PI * 0.92);
      const launchPunch = this.gear === 1 ? 1.22 : this.gear === 2 ? 1.1 : 1.0;
      accel = effectiveThrottle * this.car.accelForce * gearPull * bandBoost * launchPunch * revLimiter * shiftCutFactor;
    }

    // Progressive ABS brake bite (stronger planting at Autobahn speeds)
    if (this.gear !== -1 && brake > 0) {
      const absHighSpeedBoost = 1 + Math.min(0.28, (speedKmh / 240) * 0.28);
      accel -= this.car.brakeForce * 1.24 * absHighSpeedBoost * brake;
    }

    // Calibrated drag relative to THIS car's top-gear thrust (never stalls out in 4th gear!)
    const topGearThrust = this.car.accelForce * Math.pow(topRatio / firstRatio, 0.44) * 0.92;
    const aeroDrag = topGearThrust * 0.78 * speedFrac * speedFrac;
    const rollResist = topGearThrust * 0.14 * speedFrac;
    const engineBrake =
      throttle === 0 && this.gear >= 1
        ? (0.35 + this.speedMs * 0.042) * (1 + (this.car.gears - this.gear) * 0.18)
        : 0;
    this.speedMs += (accel - aeroDrag - engineBrake - rollResist) * dt;

    if (this.gear === -1) {
      this.speedMs = Math.max(-20, Math.min(0.3, this.speedMs));
    } else {
      this.speedMs = Math.max(0, Math.min(maxMs * 1.03, this.speedMs));
    }

    // Smooth RPM with rev-matched downshift blip & optimal manual shift hint
    if (this.revBlip > 0) {
      this.revBlip = Math.max(0, this.revBlip - dt * 5.2);
    }
    if (this.gear === 0) {
      const targetRpm = this.car.idleRpm + throttle * (this.car.redlineRpm - this.car.idleRpm) * 0.85;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, dt * 11));
    } else {
      const gMaxMs = this.gear === -1 ? 20 : (maxMs * (this.gear / this.car.gears)) * 1.05;
      const ratioFrac = Math.min(1.04, Math.abs(this.speedMs) / Math.max(5.5, gMaxMs));
      const baseRpm = this.car.idleRpm + ratioFrac * (this.car.redlineRpm - this.car.idleRpm);
      const targetRpm = Math.min(this.car.redlineRpm * 1.02, baseRpm + this.revBlip * 1450);
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, dt * 15));
    }

    if (this.shiftingMode === 'manual' && this.gear >= 1) {
      const rpmFrac = this.rpm / Math.max(1000, this.car.redlineRpm);
      if (rpmFrac >= 0.87 && this.gear < this.car.gears) this.shiftHint = 'up';
      else if (this.gear > 1 && rpmFrac < 0.3 && this.speedMs > 8) this.shiftHint = 'down';
      else this.shiftHint = null;
    } else {
      this.shiftHint = null;
    }

    // Tight bicycle-inspired steering & nose heading dynamics
    const speedFactor = Math.min(1, Math.abs(this.speedMs) / 62);
    const maxSteerAngle = THREE.MathUtils.lerp(0.34, 0.145, speedFactor);
    const targetSteerAngle = steer * maxSteerAngle;
    const steerRate = Math.abs(steer) > 0.02 ? 12.5 : 15.5;
    this.steerAngleRad = THREE.MathUtils.lerp(this.steerAngleRad, targetSteerAngle, Math.min(1, dt * steerRate));

    const absSpeed = Math.abs(this.speedMs);
    const gripScale = this.car.handling;
    const steerSign = this.speedMs >= -0.05 ? 1 : -1;
    const yawGain = THREE.MathUtils.lerp(0.46, 0.16, speedFactor);
    const desiredHeading =
      Math.abs(steer) > 0.02
        ? steerSign * this.steerAngleRad * (1.28 + 0.35 * (1 - speedFactor)) * gripScale
        : 0;

    const alignRate =
      Math.abs(steer) > 0.02
        ? (6.8 + gripScale * 2.2) * (0.45 + 0.55 * Math.min(1, absSpeed / 12))
        : 7.4 + 2.8 * speedFactor;
    const prevHeading = this.headingOffsetRad;
    this.headingOffsetRad = THREE.MathUtils.lerp(
      this.headingOffsetRad,
      desiredHeading * (0.55 + yawGain * 1.15),
      Math.min(1, dt * alignRate)
    );
    this.headingOffsetRad = THREE.MathUtils.clamp(this.headingOffsetRad, -0.44, 0.44);

    const yawVel = (this.headingOffsetRad - prevHeading) / Math.max(0.008, dt);
    this.lateralG = THREE.MathUtils.clamp(yawVel * absSpeed * 0.045, -1.6, 1.6);

    const prevS = this.roadS;
    const latStep = Math.sin(this.headingOffsetRad) * this.speedMs * dt;
    const fwdStep = Math.cos(this.headingOffsetRad) * this.speedMs * dt;
    // Apply real crash recoil impulse (lateral knockback + whip yaw spin)
    this.laneX += latStep + this.crashLatVel * dt;
    this.headingOffsetRad = THREE.MathUtils.clamp(this.headingOffsetRad + this.crashYawVel * dt, -0.78, 0.78);
    this.crashLatVel *= Math.pow(0.06, dt);
    this.crashYawVel *= Math.pow(0.05, dt);

    // Dynamic road edges with physical guardrail bounce, scrape damage & recoil!
    const minLaneX = road.hasMedian ? 1.9 : -road.halfWidth + 1.4;
    const maxLaneX = road.halfWidth - (road.hasMedian ? 1.1 : 1.2);
    if (this.laneX < minLaneX) {
      this.laneX = minLaneX;
      const impact = Math.abs(this.crashLatVel) + Math.abs(Math.sin(this.headingOffsetRad) * this.speedMs);
      if (impact > 2.2 && this.crashCooldown <= 0) {
        const sev = Math.min(1, impact / 18);
        this.speedMs *= Math.max(0.68, 0.96 - sev * 0.18);
        this.crashShake = Math.max(this.crashShake, 0.28 + sev * 0.55);
        this.crashFlash = Math.max(this.crashFlash, sev * 0.42);
        this.crashLatVel = Math.max(2.2, Math.abs(this.crashLatVel) * 0.52);
        this.crashYawVel = Math.max(0.65, sev * 1.4);
        this.rollTilt = THREE.MathUtils.clamp(this.rollTilt + 0.045 * sev, -0.09, 0.09);
        this.vehicleHealthPct = Math.max(0, this.vehicleHealthPct - Math.round(sev * 9));
        this.crashCooldown = 0.24;
        autobahnAudio.playCrash(Math.max(0.24, sev * 0.65));
        this.smoothTimer = 0;
      } else if (this.headingOffsetRad < -0.025) {
        this.speedMs *= 0.97;
        this.crashShake = Math.max(this.crashShake, 0.18);
        this.smoothTimer = 0;
      }
      this.headingOffsetRad = Math.max(0, this.headingOffsetRad * 0.25 + 0.03);
      this.steerAngleRad = Math.max(0, this.steerAngleRad * 0.4);
    } else if (this.laneX > maxLaneX) {
      this.laneX = maxLaneX;
      const impact = Math.abs(this.crashLatVel) + Math.abs(Math.sin(this.headingOffsetRad) * this.speedMs);
      if (impact > 2.2 && this.crashCooldown <= 0) {
        const sev = Math.min(1, impact / 18);
        this.speedMs *= Math.max(0.68, 0.96 - sev * 0.18);
        this.crashShake = Math.max(this.crashShake, 0.28 + sev * 0.55);
        this.crashFlash = Math.max(this.crashFlash, sev * 0.42);
        this.crashLatVel = -Math.max(2.2, Math.abs(this.crashLatVel) * 0.52);
        this.crashYawVel = -Math.max(0.65, sev * 1.4);
        this.rollTilt = THREE.MathUtils.clamp(this.rollTilt - 0.045 * sev, -0.09, 0.09);
        this.vehicleHealthPct = Math.max(0, this.vehicleHealthPct - Math.round(sev * 9));
        this.crashCooldown = 0.24;
        autobahnAudio.playCrash(Math.max(0.24, sev * 0.65));
        this.smoothTimer = 0;
      } else if (this.headingOffsetRad > 0.025) {
        this.speedMs *= 0.97;
        this.crashShake = Math.max(this.crashShake, 0.18);
        this.smoothTimer = 0;
      }
      this.headingOffsetRad = Math.min(0, this.headingOffsetRad * 0.25 - 0.03);
      this.steerAngleRad = Math.min(0, this.steerAngleRad * 0.4);
    }

    // Dynamic cockpit suspension weight transfer (squat on launch, dive on brake, roll in corners)
    const targetPitch = THREE.MathUtils.clamp(accel * 0.0028, -0.052, 0.042);
    const targetRoll = THREE.MathUtils.clamp(-this.lateralG * 0.024 - this.steerAngleRad * 0.04, -0.048, 0.048);
    this.pitchBounce = THREE.MathUtils.lerp(this.pitchBounce, targetPitch, Math.min(1, dt * 8.5));
    this.rollTilt = THREE.MathUtils.lerp(this.rollTilt, targetRoll, Math.min(1, dt * 9.5));

    // Advance arc-length around closed loop or linear city/Landstraße branch
    if (road.closed) {
      this.roadS = (((this.roadS + fwdStep) % road.totalLength) + road.totalLength) % road.totalLength;
    } else {
      this.roadS = Math.max(0, Math.min(road.totalLength, this.roadS + fwdStep));
    }
    this.distanceM += Math.abs(fwdStep);

    // Check Ausfahrt exits ahead on current road
    let closestExit: RoadExitDef | null = null;
    let closestExitDist = Infinity;
    for (const ex of road.exits) {
      const dist = road.closed
        ? ((ex.commitS - this.roadS + road.totalLength) % road.totalLength)
        : ex.commitS - this.roadS;
      if (dist >= -28 && dist <= 420 && dist < closestExitDist) {
        closestExitDist = dist;
        closestExit = ex;
      }
    }

    if (closestExit && this.exitCooldown <= 0) {
      const armed = this.laneX >= road.halfWidth - 4.4 || this.turnSignal === 1;
      const inExitZone = closestExitDist <= 95 || (this.roadS >= closestExit.startS && this.roadS <= closestExit.endS);
      this.activeExitPrompt = {
        exitId: closestExit.id,
        routeBadge: closestExit.routeBadge,
        label: closestExit.label,
        roadKind: closestExit.targetRoadKind,
        distanceM: Math.max(0, Math.round(closestExitDist)),
        inExitZone,
        armed,
      };
      this.pendingExitDef = closestExit;
      if (armed && this.crossedForward(prevS, this.roadS, closestExit.commitS, road)) {
        this.enterExitRoad(closestExit);
      }
    } else {
      this.activeExitPrompt = null;
      this.pendingExitDef = null;
    }

    // Merge back onto A8 Autobahn at end of city / Landstraße branch (smooth merge angle!)
    if (!road.closed && road.mergeTarget && this.roadS >= road.totalLength - 4) {
      const target = this.world.roads[road.mergeTarget.roadId];
      if (target) {
        this.currentRoadId = road.mergeTarget.roadId;
        this.roadS = road.mergeTarget.s;
        this.laneX = Math.min(target.halfWidth - 1.3, road.mergeTarget.laneX + 1.15);
        this.headingOffsetRad = -0.12;
        this.turnSignal = 0;
        this.exitCooldown = 1.8;
        this.setNotice(`Merged smoothly onto ${target.name}`, 'info', 2.8);
      }
    }

    // Fuel consumption & Tankstelle refuel (same road check!)
    if (this.speedMs > 1) {
      this.fuelPct = Math.max(0, this.fuelPct - (0.045 + throttle * 0.14) * dt);
    }
    for (const gas of this.world.gasStations) {
      if (gas.roadId !== this.currentRoadId) continue;
      const gasDist = this.roadAbsDist(this.roadS, gas.s, this.currentRoad);
      if (gasDist < 32 && this.laneX >= gas.minLaneX && (this.fuelPct < 99.5 || this.vehicleHealthPct < 99.5)) {
        this.fuelPct = Math.min(100, this.fuelPct + dt * 38);
        this.vehicleHealthPct = Math.min(100, this.vehicleHealthPct + dt * 45);
        this.refuelTimer += dt;
        if (this.refuelTimer > 0.4) {
          this.refuelTimer = 0;
          this.setNotice('Tankstelle · Refueling & Repairing...', 'info', 1.4);
        }
      }
    }

    // Track best speed & push distance deltas
    if (speedKmh > this.bestSessionSpeedKmh) this.bestSessionSpeedKmh = speedKmh;
    if (this.distanceM - this.lastReportedDistanceM >= 250) {
      const kmDelta = (this.distanceM - this.lastReportedDistanceM) / 1000;
      this.lastReportedDistanceM = this.distanceM;
      this.callbacks.onDistanceKm(kmDelta, Math.round(this.bestSessionSpeedKmh));
    }

    // Check Speed Trap (Blitzer) crossings on current road
    for (const trap of this.world.speedTraps) {
      if (trap.roadId !== this.currentRoadId) continue;
      if (this.crossedForward(prevS, this.roadS, trap.s, this.currentRoad) && this.trapCooldown <= 0) {
        this.trapCooldown = 1.6;
        if (speedKmh >= trap.limitKmh) {
          (trap.flashMesh.material as THREE.MeshBasicMaterial).opacity = 1;
          autobahnAudio.playCameraFlash();
          const bonus = Math.round(180 + (speedKmh - trap.limitKmh) * 3.5);
          this.awardCash(bonus, `Blitzer ${Math.round(speedKmh)} km/h!`);
          for (const q of this.quests) {
            if (q.kind === 'speed-trap' && speedKmh >= (q.targetSpeedKmh ?? trap.limitKmh)) {
              q.progress = q.target;
              this.completeQuest(q);
              break;
            }
          }
        }
      }
    }

    // Check Express Checkpoint & Smooth VIP quests
    for (const q of [...this.quests]) {
      if (q.timeRemainingSec !== null) {
        q.timeRemainingSec -= dt;
        if (q.timeRemainingSec <= 0) {
          this.setNotice(`Quest expired: ${q.title}`, 'warning', 2.4);
          this.quests = this.quests.map((x) => (x.id === q.id ? this.createQuest(q.kind) : x));
          continue;
        }
      }
      if (q.kind === 'checkpoint' && q.targetRoadS !== undefined) {
        if (
          this.currentRoadId === 'a8-main' &&
          this.crossedForward(prevS, this.roadS, q.targetRoadS, this.currentRoad)
        ) {
          q.progress = 1;
          this.completeQuest(q);
        }
      } else if (q.kind === 'smooth-vip') {
        if (speedKmh >= 100 && this.crashShake < 0.05) {
          this.smoothTimer += dt;
          q.progress = Math.min(q.target, this.smoothTimer);
          if (this.smoothTimer >= q.target) {
            this.smoothTimer = 0;
            this.completeQuest(q);
          }
        }
      }
    }
  }

  private roadAbsDist(a: number, b: number, road: RoadSegmentData): number {
    if (!road.closed) return Math.abs(a - b);
    const L = road.totalLength;
    const d = Math.abs(a - b) % L;
    return Math.min(d, L - d);
  }

  private roadForwardDiff(fromS: number, toS: number, road: RoadSegmentData): number {
    if (!road.closed) return toS - fromS;
    const L = road.totalLength;
    let d = (toS - fromS) % L;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    return d;
  }

  private crossedForward(prevS: number, currS: number, targetS: number, road: RoadSegmentData): boolean {
    if (!road.closed) {
      return prevS <= targetS && currS >= targetS;
    }
    const L = road.totalLength;
    const step = (currS - prevS + L) % L;
    if (step > 200) return false;
    const dist = (targetS - prevS + L) % L;
    return dist <= step;
  }

  private stepTraffic(dt: number): number {
    let closestEmProx = 0;
    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    const flashPhase = Math.floor(this.elapsedTime * 7.5) % 2 === 0;
    const drawDistSq = this.effectiveLowEnd ? 290 * 290 : 440 * 440;
    const wheelDistSq = 120 * 120;

    // Pre-collect active same-road forward vehicles ONCE to cut O(N^2) down sharply!
    const sameRoadList = this.tmpSameRoadTraffic;
    sameRoadList.length = 0;
    for (let i = 0; i < this.traffic.length; i++) {
      const a = this.traffic[i];
      if (a.enabled && a.roadId === this.currentRoadId && a.dir === 1) {
        sameRoadList.push(a);
      }
    }

    for (let i = 0; i < this.traffic.length; i++) {
      const actor = this.traffic[i];
      if (!actor.enabled) continue;
      const road = this.world.roads[actor.roadId];
      if (!road) continue;

      const sameRoad = actor.roadId === this.currentRoadId;
      let targetSpeed = actor.cruiseSpeedMs;
      let targetLaneX = actor.baseLaneX;
      let braking = false;

      if (sameRoad && actor.dir === 1 && !actor.emergency) {
        // Following gap against same-road forward vehicles
        for (let j = 0; j < sameRoadList.length; j++) {
          const other = sameRoadList[j];
          if (other === actor) continue;
          if (Math.abs(other.laneX - actor.laneX) > 1.85) continue;
          const gap = this.roadForwardDiff(actor.s, other.s, road);
          if (gap > 0 && gap < 38) {
            const safeGap = actor.bundle.length * 0.5 + other.bundle.length * 0.5 + 10;
            if (gap < safeGap + 20) {
              targetSpeed = Math.min(targetSpeed, other.speedMs * 0.9);
              braking = true;
            }
          }
        }

        // Queue realistically behind live Oversize Heavy Transport or VIP Escort
        for (let c = 0; c < this.convoys.length; c++) {
          const cv = this.convoys[c];
          if (!cv.active || cv.roadId !== actor.roadId) continue;
          if (Math.abs(cv.laneX - actor.laneX) > 2.1) continue;
          const gap = this.roadForwardDiff(actor.s, cv.s, road);
          if (gap > 0 && gap < 68) {
            targetSpeed = Math.min(targetSpeed, cv.speedMs * 0.92);
            braking = true;
          }
        }

        // Slow down / queue into STAU traffic jam behind incidents & pileups!
        for (let k = 0; k < this.incidents.length; k++) {
          const inc = this.incidents[k];
          if (!inc.active || inc.roadId !== actor.roadId) continue;
          const gap = this.roadForwardDiff(actor.s, inc.s, road);
          if (inc.kind === 'pileup') {
            // REAL TRAFFIC JAM (STAU): crawl queue up to 290m back & merge into open bypass lane!
            if (gap > -10 && gap < 290) {
              const crawlSpeed = gap < 36 ? 2.2 : gap < 120 ? 5.5 : 8 + (gap / 290) * 14;
              targetSpeed = Math.min(targetSpeed, crawlSpeed);
              braking = true;
              if (gap < 115 && gap > -10) {
                targetLaneX = inc.openLaneX;
              }
            }
          } else if (Math.abs(inc.laneX - actor.laneX) <= 2.1 && gap > 0 && gap < 95) {
            targetSpeed = Math.min(targetSpeed, gap < 26 ? 2.5 : Math.max(6, (gap / 95) * 18));
            braking = true;
            if (gap < 75) targetLaneX = inc.openLaneX;
          }
        }

        // Pulled-over suspect yields right onto shoulder & stops cleanly
        if (actor === this.pullOverActor) {
          targetLaneX = road.halfWidth - 1.25;
          targetSpeed = 0;
          braking = true;
        } else if (this.policeMode && this.policeLightsOn && this.running && !this.paused) {
          // RETTUNGSGASSE: AI traffic smoothly parts out of the way when Police lights are ON!
          const gapFromPlayer = this.roadForwardDiff(this.roadS, actor.s, road);
          if (gapFromPlayer > -24 && gapFromPlayer < 175) {
            if (road.hasMedian) {
              targetLaneX = actor.baseLaneX < 4.6 ? 2.05 : road.halfWidth - 1.3;
            } else {
              targetLaneX = road.halfWidth - 1.25;
            }
            targetSpeed = Math.min(targetSpeed, road.kind === 'autobahn' ? 21 : 9);
            braking = gapFromPlayer > 0 && gapFromPlayer < 80;
          }
        }
      }

      if (actor.impactCooldown > 0) actor.impactCooldown -= dt;
      if (actor.wreckedTimer > 0) {
        actor.wreckedTimer -= dt;
        targetSpeed = 0;
        braking = true;
      }

      if (actor.wreckedTimer <= 0) {
        actor.laneX = THREE.MathUtils.lerp(actor.laneX, targetLaneX, Math.min(1, dt * 1.4));
        actor.speedMs = THREE.MathUtils.lerp(actor.speedMs, targetSpeed, Math.min(1, dt * 2.8));
      } else {
        // Wrecked/spun-out vehicle skids to a stop with friction!
        actor.speedMs *= Math.pow(0.16, dt);
      }

      // Apply physical crash knockback, lateral skid & spinout rotation
      actor.laneX += actor.latVel * dt;
      actor.latVel *= Math.pow(0.08, dt);
      actor.spinYaw += actor.spinVel * dt;
      actor.spinVel *= Math.pow(0.14, dt);
      if (actor.wreckedTimer <= 0 && Math.abs(actor.spinVel) < 0.7) {
        actor.spinYaw = THREE.MathUtils.lerp(actor.spinYaw, 0, Math.min(1, dt * 3.2));
      }
      // AI guardrail bounce on impact!
      const actorMinL = road.hasMedian ? (actor.dir === 1 ? 1.85 : -road.halfWidth + 1.15) : -road.halfWidth + 1.25;
      const actorMaxL = road.hasMedian ? (actor.dir === 1 ? road.halfWidth - 1.15 : -1.85) : road.halfWidth - 1.25;
      if (actor.laneX < actorMinL) {
        actor.laneX = actorMinL;
        if (Math.abs(actor.latVel) > 1.8) {
          actor.latVel = Math.abs(actor.latVel) * 0.42;
          actor.spinVel += 1.4;
          actor.speedMs *= 0.75;
        } else {
          actor.latVel = 0;
        }
      } else if (actor.laneX > actorMaxL) {
        actor.laneX = actorMaxL;
        if (Math.abs(actor.latVel) > 1.8) {
          actor.latVel = -Math.abs(actor.latVel) * 0.42;
          actor.spinVel -= 1.4;
          actor.speedMs *= 0.75;
        } else {
          actor.latVel = 0;
        }
      }

      actor.braking = braking || (actor.wreckedTimer > 0 && Math.floor(this.elapsedTime * 5) % 2 === 0);
      if (road.closed) {
        actor.s = (((actor.s + actor.speedMs * actor.dir * dt) % road.totalLength) + road.totalLength) % road.totalLength;
      } else {
        actor.s += actor.speedMs * actor.dir * dt;
        if (actor.s > road.totalLength - 12) actor.s = 12;
        else if (actor.s < 12) actor.s = road.totalLength - 12;
      }

      // Compute road transform & DISTANCE CULL (cars behind fog/horizon cost 0 GPU draws!)
      if (!sameRoad) {
        actor.bundle.group.visible = false;
        continue;
      }

      // Chain-reaction AI-to-AI crashes when a knocked/spinning car slides into another vehicle!
      if ((actor.wreckedTimer > 0 || Math.abs(actor.latVel) > 2.2 || Math.abs(actor.spinVel) > 1.4) && actor.dir === 1) {
        for (let j = 0; j < sameRoadList.length; j++) {
          const other = sameRoadList[j];
          if (other === actor || other.impactCooldown > 0) continue;
          const gapS = this.roadForwardDiff(actor.s, other.s, road);
          if (Math.abs(gapS) < (actor.bundle.length + other.bundle.length) * 0.48) {
            const dLat = actor.laneX - other.laneX;
            if (Math.abs(dLat) < (actor.bundle.width + other.bundle.width) * 0.48) {
              actor.impactCooldown = 0.55;
              other.impactCooldown = 0.55;
              const side = dLat >= 0 ? -1 : 1;
              const totalMass = actor.mass + other.mass;
              const transfer = actor.mass / totalMass;
              other.latVel += side * (3.8 + Math.abs(actor.latVel) * 0.55) * transfer;
              actor.latVel -= side * 2.2 * (other.mass / totalMass);
              other.spinVel += side * (2.6 + Math.random() * 2.4) * transfer;
              other.wreckedTimer = Math.max(other.wreckedTimer, 6.5);
              other.speedMs *= 0.48;
              actor.speedMs *= 0.55;
              if (this.roadAbsDist(this.roadS, actor.s, road) < 120) {
                autobahnAudio.playCrash(0.45);
              }
            }
          }
        }
      }

      road.sampleFrame(actor.s, this.tmpTrfFrame);
      const wx = this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * actor.laneX;
      const wz = this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * actor.laneX;
      const dx = wx - px;
      const dz = wz - pz;
      const distSq = dx * dx + dz * dz;
      const inRange = distSq < drawDistSq;
      actor.bundle.group.visible = inRange;
      if (!inRange) {
        if (actor.bundle.strobeHaloL) actor.bundle.strobeHaloL.opacity = 0;
        if (actor.bundle.strobeHaloR) actor.bundle.strobeHaloR.opacity = 0;
        continue;
      }

      actor.bundle.group.position.set(wx, this.tmpTrfFrame.pos.y, wz);
      const yaw =
        Math.atan2(this.tmpTrfFrame.tangent.x, this.tmpTrfFrame.tangent.z) +
        (actor.dir === -1 ? Math.PI : 0) +
        actor.spinYaw;
      actor.bundle.group.rotation.y = yaw;

      // Wheel rotation only when nearby (<120m)
      if (distSq < wheelDistSq) {
        actor.wheelAngle += actor.speedMs * dt * 2.4;
        for (const w of actor.bundle.wheels) {
          w.rotation.x = actor.wheelAngle;
        }
      }
      actor.bundle.brakeMat.emissiveIntensity = actor.braking
        ? 3.1
        : this.headlights
          ? 0.95
          : 0.35;
      actor.bundle.headMat.emissiveIntensity = this.headlights ? 1.85 : 0.45;

      // Emergency German blue LED strobes (zero-PointLight additive halos!)
      if (actor.emergency && actor.bundle.strobeLeft && actor.bundle.strobeRight) {
        actor.bundle.strobeLeft.color.setHex(flashPhase ? 0x60a5fa : 0x0f172a);
        actor.bundle.strobeRight.color.setHex(!flashPhase ? 0x38bdf8 : 0x0f172a);
        const distToPlayer = Math.sqrt(distSq);
        if (actor.bundle.strobeHaloL) {
          actor.bundle.strobeHaloL.opacity = distToPlayer < 260 && flashPhase ? 0.92 : 0;
        }
        if (actor.bundle.strobeHaloR) {
          actor.bundle.strobeHaloR.opacity = distToPlayer < 260 && !flashPhase ? 0.92 : 0;
        }
        if (distToPlayer < 190) {
          const prox = Math.max(0, 1 - distToPlayer / 190);
          if (prox > closestEmProx) closestEmProx = prox;
        }
      }

      // Player interactions (only same road while actively driving)
      if (!this.running || this.paused || !sameRoad) continue;
      const forwardDiff = this.roadForwardDiff(this.roadS, actor.s, road);

      // Clean overtake tracking
      if (actor.dir === 1 && !actor.emergency) {
        if (forwardDiff > 8 && forwardDiff < 45) {
          actor.overtakenByPlayer = false;
        } else if (forwardDiff < -6 && forwardDiff > -28 && !actor.overtakenByPlayer && this.speedMs > actor.speedMs + 2) {
          actor.overtakenByPlayer = true;
          this.callbacks.onOvertake();
          for (const q of this.quests) {
            if (q.kind === 'overtakes') {
              q.progress = Math.min(q.target, q.progress + 1);
              if (q.progress >= q.target) this.completeQuest(q);
              break;
            }
          }
        }
      }

      // Rettungsgasse Emergency Yield bonus!
      if (actor.emergency) {
        if (forwardDiff < -10 && forwardDiff > -110) {
          actor.yieldAwarded = false;
        } else if (forwardDiff > 6 && forwardDiff < 38 && !actor.yieldAwarded && this.laneX >= 8.0) {
          actor.yieldAwarded = true;
          this.awardCash(250, 'Rettungsgasse Yield!');
          this.callbacks.onEmergencyYield();
          for (const q of this.quests) {
            if (q.kind === 'emergency-yield') {
              q.progress = 1;
              this.completeQuest(q);
              break;
            }
          }
        }
      }

      // Realistic momentum-based vehicle collision physics (player + AI knockback & spin!)
      if (this.crashCooldown <= 0 && actor.impactCooldown <= 0 && Math.abs(forwardDiff) < actor.bundle.length * 0.5 + 2.15) {
        const rawLatDiff = this.laneX - actor.laneX;
        const latDiff = Math.abs(rawLatDiff);
        if (latDiff < actor.bundle.width * 0.5 + 0.85) {
          const playerMass = 1.45;
          const massRatio = actor.mass / (playerMass + actor.mass); // heavier AI = stronger rebound on player!
          const aiVelFwd = actor.speedMs * actor.dir;
          const relSpeed = Math.abs(this.speedMs - aiVelFwd);
          const sev = Math.max(0.22, Math.min(1.0, relSpeed / 44));
          const pushDir = rawLatDiff >= 0 ? 1 : -1;
          const isSideswipe = Math.abs(forwardDiff) < 1.9 && latDiff > 1.2;
          const isHeadOn = actor.dir === -1 && Math.abs(this.speedMs) > 8;

          this.crashCooldown = isSideswipe ? 0.36 : 0.62;
          actor.impactCooldown = 0.55;
          this.smoothTimer = 0;

          // Physical player impulse & cockpit jolt
          this.crashShake = Math.max(this.crashShake, 0.38 + sev * (isHeadOn ? 1.15 : 0.82));
          this.crashFlash = Math.max(this.crashFlash, 0.25 + sev * (isHeadOn ? 0.72 : 0.45));
          this.crashLatVel += pushDir * (2.6 + sev * (isSideswipe ? 6.2 : 4.8)) * (0.55 + massRatio);
          this.crashYawVel += pushDir * (0.7 + sev * (isHeadOn ? 2.6 : 1.75)) * (0.5 + massRatio);
          this.pitchBounce = Math.max(-0.075, this.pitchBounce - (isSideswipe ? 0.014 : 0.052) * sev);
          this.rollTilt = THREE.MathUtils.clamp(-pushDir * (0.045 + sev * 0.055), -0.095, 0.095);

          if (isHeadOn) {
            this.speedMs = Math.max(0, this.speedMs * (0.14 + (1 - massRatio) * 0.14));
          } else if (isSideswipe) {
            this.speedMs = Math.max(0, this.speedMs * 0.86);
          } else {
            this.speedMs = Math.max(0, this.speedMs * (0.58 - massRatio * 0.32));
          }

          // Physical AI car knockback, spinout & wreck!
          const aiPush = -pushDir;
          const aiFactor = playerMass / (playerMass + actor.mass);
          actor.latVel += aiPush * (3.8 + sev * 10.5) * aiFactor;
          actor.spinVel += aiPush * (2.2 + sev * 5.8) * aiFactor;
          if (!isHeadOn && forwardDiff > 0.3) {
            actor.speedMs = Math.min(72, actor.speedMs + relSpeed * 0.55 * aiFactor);
          } else if (isHeadOn) {
            actor.speedMs *= 0.25;
          }
          if (sev > 0.38 || isHeadOn) {
            actor.wreckedTimer = Math.max(actor.wreckedTimer, isHeadOn ? 11.0 : 6.5 + sev * 3.5);
          }

          const dmg = Math.round(
            (isHeadOn ? 38 : isSideswipe ? 8 : 22) * (0.45 + sev * 0.9) * (0.65 + massRatio)
          );
          this.vehicleHealthPct = Math.max(0, this.vehicleHealthPct - dmg);
          autobahnAudio.playCrash(Math.min(1, isHeadOn ? 1.0 : sev));

          if (isHeadOn) {
            this.setNotice(`HEAD-ON CRASH (−${dmg}%)! Visit Tankstelle or Repair`, 'warning', 3.0);
          } else if (sev > 0.58) {
            this.setNotice(`HARD COLLISION (−${dmg}%)! Car damaged`, 'warning', 2.6);
          } else {
            this.setNotice(`Impact (−${dmg}%) · Keep safe Abstand!`, 'warning', 2.2);
          }
        }
      }
    }

    return closestEmProx;
  }

  private updatePlayerLights(): void {
    const isDark = this.timeOfDay === 'night' || this.timeOfDay === 'dusk';
    let intensity = 0;
    if (this.headlights) {
      if (this.effectiveLowEnd) {
        intensity = isDark ? 65 : 0;
      } else {
        intensity = isDark ? 120 : 0; // skip costly dynamic SpotLight loops in bright daytime!
      }
    }
    this.playerHeadSpotL.intensity = intensity;
    this.playerHeadSpotR.intensity = intensity;
    this.playerHeadSpotL.visible = intensity > 0;
    this.playerHeadSpotR.visible = intensity > 0;
  }

  private positionCamera(dt: number): void {
    this.currentRoad.sampleFrame(this.roadS, this.tmpFrame);
    const speedKmh = Math.abs(this.speedMs) * 3.6;

    const vib = speedKmh > 165 ? ((speedKmh - 165) / 220) * 0.01 : 0;
    const shakeX = (Math.random() - 0.5) * (vib + this.crashShake * 0.14);
    const shakeY = (Math.random() - 0.5) * (vib + this.crashShake * 0.1);

    const eyeH = 1.24;
    this.camera.position.set(
      this.tmpFrame.pos.x + this.tmpFrame.right.x * this.laneX + shakeX,
      this.tmpFrame.pos.y + eyeH + shakeY,
      this.tmpFrame.pos.z + this.tmpFrame.right.z * this.laneX
    );

    this.tmpForward.copy(this.tmpFrame.tangent);
    const combinedYaw = -this.headingOffsetRad + this.lookYaw;
    if (Math.abs(combinedYaw) > 0.001) {
      this.tmpForward.applyAxisAngle(this.tmpUp, combinedYaw);
    }
    this.tmpLookTarget
      .copy(this.camera.position)
      .addScaledVector(this.tmpForward, 42);
    this.tmpLookTarget.y += this.pitchBounce * 18;
    this.camera.lookAt(this.tmpLookTarget);
    this.camera.rotateZ(this.rollTilt);

    const targetFov = 61 + Math.min(15, (speedKmh / 340) * 15);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const road = this.currentRoad;
    const region = road.regionAtS(this.roadS);
    const meta = AUTOBAHN_REGION_LABELS[region];
    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    const radarRangeSq = 750 * 750;

    let emergencyAlert: AutobahnHudSnapshot['emergencyAlert'] = null;
    const minimapTraffic: AutobahnMinimapTraffic[] = [];
    for (const actor of this.traffic) {
      if (!actor.bundle.group.visible) continue;
      const dx = actor.bundle.group.position.x - px;
      const dz = actor.bundle.group.position.z - pz;
      if (dx * dx + dz * dz <= radarRangeSq) {
        minimapTraffic.push({
          x: actor.bundle.group.position.x,
          z: actor.bundle.group.position.z,
          emergency: actor.emergency,
          kind: actor.kind,
        });
      }
      if (actor.emergency && actor.roadId === this.currentRoadId) {
        const diff = this.roadForwardDiff(actor.s, this.roadS, road);
        if (diff > -15 && diff < 160) {
          if (!emergencyAlert || Math.abs(diff) < emergencyAlert.distanceM) {
            emergencyAlert = {
              active: true,
              kind: actor.kind as 'polizei' | 'ambulance' | 'firetruck',
              distanceM: Math.max(0, Math.round(diff)),
            };
          }
        }
      }
    }

    let nearestTrapM: number | null = null;
    for (const trap of this.world.speedTraps) {
      if (trap.roadId !== this.currentRoadId) continue;
      const ahead = road.closed
        ? ((trap.s - this.roadS + road.totalLength) % road.totalLength)
        : trap.s - this.roadS;
      if (ahead > 0 && ahead < 500 && (nearestTrapM === null || ahead < nearestTrapM)) {
        nearestTrapM = Math.round(ahead);
      }
    }

    let nearGasStation = false;
    for (const gas of this.world.gasStations) {
      if (gas.roadId === this.currentRoadId && this.roadAbsDist(this.roadS, gas.s, road) < 95) {
        nearGasStation = true;
        break;
      }
    }

    let incidentAlert: AutobahnIncidentAlert | null = null;
    const minimapIncidents: AutobahnMinimapIncident[] = [];
    for (const inc of this.incidents) {
      if (!inc.active) continue;
      minimapIncidents.push({ x: inc.worldX, z: inc.worldZ, kind: inc.kind });
      if (inc.roadId !== this.currentRoadId) continue;
      const ahead = this.roadForwardDiff(this.roadS, inc.s, road);
      const alertRange = inc.kind === 'pileup' ? 560 : 420;
      if (ahead > -10 && ahead < alertRange) {
        if (!incidentAlert || ahead < incidentAlert.distanceM) {
          incidentAlert = {
            kind: inc.kind,
            title:
              inc.kind === 'pileup'
                ? 'STAU · MASSENCRASH'
                : inc.kind === 'accident'
                  ? 'UNFALL AHEAD'
                  : inc.kind === 'roadwork'
                    ? 'BAUSTELLE'
                    : 'PANNE · BREAKDOWN',
            laneLabel: inc.laneLabel,
            distanceM: Math.max(0, Math.round(ahead)),
          };
        }
      }
    }

    let escortAlert: AutobahnEscortAlert | null = null;
    const minimapEvents: AutobahnMinimapEvent[] = [];
    for (const cv of this.convoys) {
      if (!cv.active) continue;
      minimapEvents.push({ x: cv.worldX, z: cv.worldZ, kind: cv.kind });
      if (cv.roadId !== this.currentRoadId) continue;
      const ahead = this.roadForwardDiff(this.roadS, cv.s, road);
      if (ahead > -150 && ahead < 440) {
        escortAlert = {
          kind: cv.kind,
          title: cv.kind === 'vip-escort' ? 'VIP ESCORT CONVOY' : 'SCHWERTRANSPORT',
          subtitle:
            cv.kind === 'vip-escort'
              ? 'Polizei Staatskonvoi · Keep right (+€320)'
              : 'Wide load ahead · Pass on left (+€220)',
          distanceM: Math.round(Math.abs(ahead)),
        };
      }
    }

    const yaw = Math.atan2(this.tmpFrame.tangent.x, this.tmpFrame.tangent.z) - this.headingOffsetRad;
    const activeQuest = this.quests.find((q) => q.id === this.activeQuestId) ?? null;

    let policeCallSnap: PoliceCallState | null = null;
    if (this.policeMode && this.policeCall) {
      const distM = Math.max(0, Math.round(this.roadAbsDist(this.roadS, this.policeCall.s, road)));
      policeCallSnap = {
        id: this.policeCall.id,
        kind: this.policeCall.kind,
        codeLabel: this.policeCall.codeLabel,
        roadBadge: this.policeCall.roadBadge,
        title: this.policeCall.title,
        subtitle: this.policeCall.subtitle,
        distanceM: distM,
        etaSec: Math.max(1, Math.round(distM / 42)),
        rewardEur: this.policeCall.rewardEur,
        accepted: this.policeCall.accepted,
        targetX: this.policeCall.worldX,
        targetZ: this.policeCall.worldZ,
      };
    }

    let policePulloverSnap: PolicePulloverState | null = null;
    if (this.policeMode && this.pullOverActor) {
      const gap = this.roadForwardDiff(this.roadS, this.pullOverActor.s, road);
      policePulloverSnap = {
        phase: this.pullOverActor.speedMs < 2.2 ? 'stopped' : this.pullOverActor.speedMs < 12 ? 'stopping' : 'signaling',
        reason: this.pullOverReason,
        distanceM: Math.round(Math.abs(gap)),
        progressPct: Math.round(this.pullOverProgress),
        rewardEur: this.pullOverReward,
        targetX: this.pullOverActor.bundle.group.position.x,
        targetZ: this.pullOverActor.bundle.group.position.z,
      };
    }

    let policePursuitSnap: PolicePursuitState | null = null;
    if (this.policeMode && this.pursuitActive) {
      const gap = this.roadForwardDiff(this.roadS, this.pursuitS, road);
      policePursuitSnap = {
        suspectName: this.pursuitSuspectName,
        speedKmh: Math.round(this.pursuitSpeedMs * 3.6),
        distanceM: Math.round(Math.abs(gap)),
        integrityPct: Math.round(this.pursuitIntegrity),
        pitHits: this.pursuitPitHits,
        disabled: this.pursuitDisabled,
        arrestPct: Math.round(this.pursuitArrestPct),
        rewardEur: this.pursuitReward,
        targetX: this.pursuitWorldX,
        targetZ: this.pursuitWorldZ,
      };
    }

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(this.speedMs) * 3.6),
      rpm: Math.round(this.rpm),
      redlineRpm: this.car.redlineRpm,
      gear: this.gear,
      shiftingMode: this.shiftingMode,
      shiftHint: this.shiftHint,
      fuelPct: Math.round(this.fuelPct),
      headlights: this.headlights,
      turnSignal: this.turnSignal,
      roadId: this.currentRoadId,
      roadKind: road.kind,
      roadRouteBadge: road.routeBadge,
      speedLimitKmh: road.speedLimitKmh,
      regionName: meta.name,
      regionHint: meta.hint,
      distanceKm: Number((this.distanceM / 1000).toFixed(2)),
      activeQuest: activeQuest ? { ...activeQuest } : null,
      availableQuests: this.quests.map((q) => ({ ...q })),
      noticeText: this.noticeText,
      noticeTone: this.noticeTone,
      emergencyAlert,
      incidentAlert,
      escortAlert,
      exitPrompt: this.activeExitPrompt ? { ...this.activeExitPrompt } : null,
      nearestTrapM,
      nearGasStation,
      playerHeadingRad: yaw,
      playerX: px,
      playerZ: pz,
      roadS: this.roadS,
      totalRoadLength: road.totalLength,
      minimapTraffic,
      minimapIncidents,
      minimapEvents,
      policeMode: this.policeMode,
      policeLightsOn: this.policeLightsOn,
      policeSirenOn: this.policeSirenOn,
      policeCall: policeCallSnap,
      policePullover: policePulloverSnap,
      policePursuit: policePursuitSnap,
      canPullOver: this.policeMode && !this.pullOverActor && Boolean(this.findPullOverCandidate()),
      policeStats: { ...this.policeStats },
      vehicleHealthPct: Math.round(this.vehicleHealthPct),
      crashFlash: Number(this.crashFlash.toFixed(2)),
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestoredHandler);

    this.world.dispose();
    this.cockpit.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    autobahnAudio.updateTelemetry({
      rpm: 800,
      redline: 6000,
      throttle: 0,
      speedKmh: 0,
      active: false,
      emergencyProximity: 0,
      dt: 0.016,
    });
  }
}
