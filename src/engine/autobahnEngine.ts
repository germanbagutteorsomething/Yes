import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AUTOBAHN_REGION_LABELS,
  getAutobahnCar,
  type AutobahnCarSpec,
  type AutobahnHudSnapshot,
  type AutobahnMinimapTraffic,
  type AutobahnQuest,
  type AutobahnRadioStationId,
  type AutobahnShiftingMode,
  type AutobahnTimeOfDay,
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
  FORWARD_LANE_X,
  ONCOMING_LANE_X,
  ROAD_HALF_WIDTH,
  type AutobahnWorldData,
  type RoadFrame,
} from './autobahnWorld';

interface TrafficActor {
  bundle: TrafficMeshBundle;
  kind: TrafficVehicleKind;
  emergency: boolean;
  s: number;
  laneX: number;
  dir: 1 | -1;
  speedMs: number;
  cruiseSpeedMs: number;
  braking: boolean;
  overtakenByPlayer: boolean;
  yieldAwarded: boolean;
  wheelAngle: number;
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
    skyHex: 0xbad6eb,
    fogHex: 0xc8deee,
    fogDensity: 0.0014,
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
    skyHex: 0x8cc0e8,
    fogHex: 0xb7d5ec,
    fogDensity: 0.00095,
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
    skyHex: 0xe6a16b,
    fogHex: 0xdba072,
    fogDensity: 0.00145,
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

export class AutobahnSimulationEngine {
  private container: HTMLElement;
  private callbacks: AutobahnEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private gl: WebGLRenderingContext | WebGL2RenderingContext;

  private world: AutobahnWorldData;
  private cockpit: CockpitRig;
  private traffic: TrafficActor[] = [];

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private playerHeadSpotL: THREE.SpotLight;
  private playerHeadSpotR: THREE.SpotLight;

  // Vehicle & player state
  private car: AutobahnCarSpec;
  private shiftingMode: AutobahnShiftingMode = 'auto';
  private timeOfDay: AutobahnTimeOfDay = 'golden';
  private radioStation: AutobahnRadioStationId = 'berlin-house';
  private trafficDensity = 60;
  private headlights = true;
  private turnSignal: -1 | 0 | 1 = 0;
  private blinkTimer = 0;
  private blinkOn = false;

  private running = false;
  private paused = false;
  private disposed = false;

  private roadS = 0;
  private laneX = 6.75; // middle German lane
  private lateralVel = 0;
  private speedMs = 0; // forward speed (negative = reverse)
  private gear = 1; // -1=R, 0=N, 1..gears
  private rpm = 850;
  private fuelPct = 100;
  private cashEur = 0;
  private distanceM = 0;
  private lastReportedDistanceM = 0;
  private bestSessionSpeedKmh = 0;

  // Freelook & feel
  private lookYaw = 0;
  private draggingLook = false;
  private lastDragX = 0;
  private pitchBounce = 0;
  private rollTilt = 0;
  private crashShake = 0;
  private crashCooldown = 0;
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
    this.rpm = this.car.idleRpm;

    autobahnAudio.setEngineVoice(this.car.engineVoice);
    autobahnAudio.setRadioStation(this.radioStation);

    // WebGLRenderer with safe software-GL detection
    const canvas = document.createElement('canvas');
    const glCtx = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
      ?? canvas.getContext('webgl', { antialias: true });
    this.isSoftwareGl = glCtx ? detectSoftwareGl(glCtx) : false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.gl = this.renderer.getContext();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    // Scene & Environment (RoomEnvironment everywhere for rich metallic paint reflections)
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.fog = new THREE.FogExp2(0xdba072, 0.0014);

    // Camera (First-person only!)
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 2600);
    this.scene.add(this.camera);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xfcd39a, 0x473a2c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb56b, 2.5);
    this.sunLight.position.set(160, 120, -140);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    }
    this.scene.add(this.sunLight);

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
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildAutobahnWorld(maxAniso);
    this.scene.add(this.world.group);

    this.cockpit = buildCockpitRig(this.car);
    this.camera.add(this.cockpit.group);

    this.roadS = this.world.totalLength * 0.015;
    this.laneX = 6.75;

    // Spawn AI traffic & emergency fleet
    this.spawnTraffic();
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

    // Start live preview render right away (even behind title overlay!)
    this.positionCamera(0.016);
    this.cockpit.updateCluster({
      speedKmh: 0,
      rpm: this.rpm,
      redlineRpm: this.car.redlineRpm,
      gear: this.gear,
      mode: this.shiftingMode,
      fuelPct: this.fuelPct,
      headlights: this.headlights,
      turnSignal: this.turnSignal,
      blinkOn: false,
    });
    this.emitHud();
    this.lastFrameMs = performance.now();
    this.startLoop();
  }

  private spawnTraffic(): void {
    const kinds: TrafficVehicleKind[] = ['sedan', 'hatchback', 'suv', 'sedan', 'van', 'truck', 'hatchback'];
    const total = this.world.totalLength;

    // 24 Forward civilian vehicles (scaled live by trafficDensity 0..100%)
    for (let i = 0; i < 24; i++) {
      const kind = kinds[i % kinds.length];
      const laneIdx = kind === 'truck' || kind === 'van' ? 2 : i % 3;
      const laneX = FORWARD_LANE_X[laneIdx];
      const baseKmh = laneIdx === 2 ? 84 + (i % 3) * 6 : laneIdx === 1 ? 112 + (i % 4) * 7 : 148 + (i % 3) * 14;
      const color = CIVILIAN_COLORS[i % CIVILIAN_COLORS.length];
      const bundle = buildTrafficVehicle(kind, color);
      this.scene.add(bundle.group);
      this.traffic.push({
        bundle,
        kind,
        emergency: false,
        s: (this.roadS + 75 + i * 180) % total,
        laneX,
        dir: 1,
        speedMs: baseKmh / 3.6,
        cruiseSpeedMs: baseKmh / 3.6,
        braking: false,
        overtakenByPlayer: false,
        yieldAwarded: false,
        wheelAngle: 0,
      });
    }

    // 18 Oncoming civilian vehicles (scaled live by trafficDensity 0..100%)
    for (let i = 0; i < 18; i++) {
      const kind = kinds[(i + 2) % kinds.length];
      const laneIdx = kind === 'truck' ? 2 : i % 3;
      const laneX = ONCOMING_LANE_X[laneIdx];
      const baseKmh = laneIdx === 2 ? 88 : laneIdx === 1 ? 118 : 152;
      const color = CIVILIAN_COLORS[(i + 4) % CIVILIAN_COLORS.length];
      const bundle = buildTrafficVehicle(kind, color);
      this.scene.add(bundle.group);
      this.traffic.push({
        bundle,
        kind,
        emergency: false,
        s: (this.roadS + 120 + i * 240) % total,
        laneX,
        dir: -1,
        speedMs: baseKmh / 3.6,
        cruiseSpeedMs: baseKmh / 3.6,
        braking: false,
        overtakenByPlayer: true,
        yieldAwarded: true,
        wheelAngle: 0,
      });
    }

    // 3 Active German Emergency Vehicles (Polizei, Rettungswagen Ambulance, Feuerwehr Fire Truck)
    const emFleet: { kind: TrafficVehicleKind; offset: number; kmh: number }[] = [
      { kind: 'polizei', offset: -220, kmh: 196 },
      { kind: 'ambulance', offset: 950, kmh: 162 },
      { kind: 'firetruck', offset: 2250, kmh: 138 },
    ];
    for (const em of emFleet) {
      const bundle = buildTrafficVehicle(em.kind);
      this.scene.add(bundle.group);
      this.traffic.push({
        bundle,
        kind: em.kind,
        emergency: true,
        s: ((this.roadS + em.offset) % total + total) % total,
        laneX: FORWARD_LANE_X[0], // fast left lane emergency corridor
        dir: 1,
        speedMs: em.kmh / 3.6,
        cruiseSpeedMs: em.kmh / 3.6,
        braking: false,
        overtakenByPlayer: true,
        yieldAwarded: false,
        wheelAngle: 0,
      });
    }

    this.applyTrafficVisibility();
  }

  private applyTrafficVisibility(): void {
    const fwdActive = Math.round((this.trafficDensity / 100) * 24);
    const oncActive = Math.round((this.trafficDensity / 100) * 18);
    const emEnabled = this.trafficDensity >= 15;
    let fwdSeen = 0;
    let oncSeen = 0;
    for (const actor of this.traffic) {
      if (actor.emergency) {
        actor.bundle.group.visible = emEnabled;
        if (!emEnabled && actor.bundle.strobeGlow) actor.bundle.strobeGlow.intensity = 0;
      } else if (actor.dir === 1) {
        actor.bundle.group.visible = fwdSeen < fwdActive;
        fwdSeen++;
      } else {
        actor.bundle.group.visible = oncSeen < oncActive;
        oncSeen++;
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

  public resetPosition(): void {
    this.roadS = this.world.totalLength * 0.015;
    this.laneX = 6.75;
    this.speedMs = 0;
    this.lateralVel = 0;
    this.gear = 1;
    this.fuelPct = 100;
    this.lookYaw = 0;
    this.setNotice('Reset to A8 München start lane', 'info', 2.2);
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
      autobahnAudio.playShift();
    }
  }

  public shiftDown(): void {
    if (this.shiftingMode !== 'manual') {
      this.setShiftingMode('manual');
    }
    if (this.gear > -1) {
      this.gear -= 1;
      autobahnAudio.playShift();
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

  private applyTimeOfDay(tod: AutobahnTimeOfDay): void {
    const p = TIME_PRESETS[tod];
    this.scene.background = new THREE.Color(p.skyHex);
    this.scene.fog = new THREE.FogExp2(p.fogHex, p.fogDensity);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiInt;
    this.sunLight.color.setHex(p.sunHex);
    this.sunLight.intensity = p.sunInt;
    const elevRad = (p.sunElev * Math.PI) / 180;
    this.sunLight.position.set(
      Math.cos(elevRad) * 240,
      Math.sin(elevRad) * 260,
      -180
    );
    this.renderer.toneMappingExposure = p.exposure;
    for (const m of this.world.streetLampMats) {
      m.emissiveIntensity = p.lampInt;
    }
    for (const m of this.world.houseWindowMats) {
      m.emissiveIntensity = tod === 'night' || tod === 'dusk' ? 0.28 : 0.03;
    }
    this.cockpit.cabinLight.intensity = p.cabinInt;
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

      if (nowMs - this.lastHudMs >= 85) {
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
    if (this.crashShake > 0) this.crashShake = Math.max(0, this.crashShake - dt * 2.8);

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

    const totalLen = this.world.totalLength;

    if (this.running && !this.paused) {
      this.stepPlayerPhysics(dt);
    } else if (!this.running) {
      // Gentle scenic live preview cruise along A8 behind the start overlay
      this.roadS = (this.roadS + 14 * dt) % totalLen;
      this.speedMs = 14;
      this.rpm = 2100;
      this.gear = 3;
    }

    const closestEmergencyProx = this.stepTraffic(dt);
    this.updatePlayerLights();
    this.positionCamera(dt);

    // Update cockpit animations & screens
    const steerInput = this.getSteerInput();
    this.cockpit.steeringWheel.rotation.z = THREE.MathUtils.lerp(
      this.cockpit.steeringWheel.rotation.z,
      -steerInput * 0.72,
      Math.min(1, dt * 10)
    );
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
    this.cockpit.updateCluster({
      speedKmh,
      rpm: this.rpm,
      redlineRpm: this.car.redlineRpm,
      gear: this.gear,
      mode: this.shiftingMode,
      fuelPct: this.fuelPct,
      headlights: this.headlights,
      turnSignal: this.turnSignal,
      blinkOn: this.blinkOn,
    });

    const activeQ = this.quests.find((q) => q.id === this.activeQuestId) ?? null;
    const region = this.world.regionAtS(this.roadS);
    this.cockpit.updateRadio({
      stationId: this.radioStation,
      cashEur: this.cashEur,
      regionName: AUTOBAHN_REGION_LABELS[region].name,
      questLabel: activeQ ? `${activeQ.title} (${Math.round(activeQ.progress)}/${activeQ.target})` : null,
      time: this.elapsedTime,
    });

    const throttle = this.getThrottle();
    autobahnAudio.updateTelemetry({
      rpm: this.rpm,
      redline: this.car.redlineRpm,
      throttle,
      speedKmh,
      active: this.running && !this.paused,
      emergencyProximity: closestEmergencyProx,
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
    const left = this.touchControls.left || this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.touchControls.right || this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  private stepPlayerPhysics(dt: number): void {
    const throttle = this.getThrottle();
    const brake = this.getBrake();
    const steer = this.getSteerInput();

    const maxMs = this.car.topSpeedKmh / 3.6;
    const speedKmh = this.speedMs * 3.6;
    const outOfFuel = this.fuelPct <= 0.1;

    // Automatic transmission shift schedule
    if (this.shiftingMode === 'auto') {
      if (this.speedMs <= 0.5 && brake > 0 && throttle === 0) {
        this.gear = -1;
      } else if (this.gear === -1 && throttle > 0 && this.speedMs >= -0.8) {
        this.gear = 1;
      }
      if (this.gear >= 1) {
        const ratioFrac = this.speedMs / maxMs;
        const desiredGear = Math.max(
          1,
          Math.min(this.car.gears, Math.floor(ratioFrac * this.car.gears * 1.16) + 1)
        );
        if (desiredGear !== this.gear) {
          this.gear = desiredGear;
          autobahnAudio.playShift();
        }
      }
    }

    // Drive acceleration & drag
    let accel = 0;
    const effectiveThrottle = outOfFuel ? 0.18 : throttle; // limp mode if empty

    if (this.gear === -1) {
      if (brake > 0) accel = -6.5;
      else if (throttle > 0) accel = 10.5;
    } else if (this.gear === 0) {
      accel = 0;
    } else {
      const ratio = this.car.gearRatios[this.gear - 1] ?? 1;
      const maxGearSpeedMs = (maxMs * (this.gear / this.car.gears)) * 1.1;
      const gearFrac = Math.max(0, this.speedMs / Math.max(5, maxGearSpeedMs));
      const revLimiter = this.shiftingMode === 'manual' && gearFrac > 1.01 ? 0 : 1;
      const torqueCurve = Math.max(0.28, (ratio / 2.2) * (1 - gearFrac * 0.42));
      accel = effectiveThrottle * this.car.accelForce * torqueCurve * revLimiter;
    }

    // Braking & engine drag
    if (this.gear !== -1 && brake > 0) {
      accel -= this.car.brakeForce * brake;
    }
    const aeroDrag = 0.00062 * this.speedMs * Math.abs(this.speedMs);
    const rollResist = this.speedMs * 0.14;
    this.speedMs += (accel - aeroDrag - rollResist) * dt;

    if (this.gear === -1) {
      this.speedMs = Math.max(-18, Math.min(0.4, this.speedMs));
    } else {
      this.speedMs = Math.max(0, Math.min(maxMs * 1.03, this.speedMs));
    }

    // RPM calculation
    if (this.gear === 0) {
      const targetRpm = this.car.idleRpm + throttle * (this.car.redlineRpm - this.car.idleRpm) * 0.78;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, dt * 8));
    } else {
      const gMaxMs = this.gear === -1 ? 18 : (maxMs * (this.gear / this.car.gears)) * 1.05;
      const ratioFrac = Math.min(1.04, Math.abs(this.speedMs) / Math.max(6, gMaxMs));
      const targetRpm = this.car.idleRpm + ratioFrac * (this.car.redlineRpm - this.car.idleRpm);
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, dt * 11));
    }

    // Smooth steering (lane movement)
    const steerAuthority = Math.min(1, 0.28 + Math.abs(this.speedMs) / 20);
    const targetLatVel = steer * 7.8 * this.car.handling * steerAuthority;
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, targetLatVel, Math.min(1, dt * 9));
    this.laneX += this.lateralVel * dt;

    // Soft guardrail & median bounce
    if (this.laneX < 1.9) {
      this.laneX = 1.9;
      if (this.lateralVel < -2) {
        this.speedMs *= 0.94;
        this.crashShake = 0.35;
        this.smoothTimer = 0;
      }
      this.lateralVel = Math.max(0, this.lateralVel);
    } else if (this.laneX > ROAD_HALF_WIDTH - 1.1) {
      this.laneX = ROAD_HALF_WIDTH - 1.1;
      if (this.lateralVel > 2) {
        this.speedMs *= 0.94;
        this.crashShake = 0.35;
        this.smoothTimer = 0;
      }
      this.lateralVel = Math.min(0, this.lateralVel);
    }

    // Dynamic cockpit suspension pitch & roll
    this.pitchBounce = THREE.MathUtils.lerp(this.pitchBounce, Math.max(-0.04, Math.min(0.04, accel * 0.0022)), Math.min(1, dt * 6));
    this.rollTilt = THREE.MathUtils.lerp(this.rollTilt, -steer * 0.025, Math.min(1, dt * 6));

    // Advance arc-length around loop
    const prevS = this.roadS;
    const deltaM = this.speedMs * dt;
    this.roadS = (((this.roadS + deltaM) % this.world.totalLength) + this.world.totalLength) % this.world.totalLength;
    this.distanceM += Math.abs(deltaM);

    // Fuel consumption & Tankstelle refuel
    if (this.speedMs > 1) {
      this.fuelPct = Math.max(0, this.fuelPct - (0.045 + throttle * 0.14) * dt);
    }
    const gasDist = this.wrappedAbsDist(this.roadS, this.world.gasStationS);
    if (gasDist < 28 && this.laneX >= 9.2 && this.fuelPct < 99.5) {
      this.fuelPct = Math.min(100, this.fuelPct + dt * 38);
      this.refuelTimer += dt;
      if (this.refuelTimer > 0.4) {
        this.refuelTimer = 0;
        this.setNotice('Tankstelle · Refueling...', 'info', 1.4);
      }
    }

    // Track best speed & push distance deltas
    if (speedKmh > this.bestSessionSpeedKmh) this.bestSessionSpeedKmh = speedKmh;
    if (this.distanceM - this.lastReportedDistanceM >= 250) {
      const kmDelta = (this.distanceM - this.lastReportedDistanceM) / 1000;
      this.lastReportedDistanceM = this.distanceM;
      this.callbacks.onDistanceKm(kmDelta, Math.round(this.bestSessionSpeedKmh));
    }

    // Check Speed Trap (Blitzer) crossings
    for (const trap of this.world.speedTraps) {
      if (this.crossedForward(prevS, this.roadS, trap.s) && this.trapCooldown <= 0) {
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
        if (this.crossedForward(prevS, this.roadS, q.targetRoadS)) {
          q.progress = 1;
          this.completeQuest(q);
        }
      } else if (q.kind === 'smooth-vip') {
        if (speedKmh >= 110 && this.crashShake < 0.05) {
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

  private wrappedAbsDist(a: number, b: number): number {
    const L = this.world.totalLength;
    const d = Math.abs(a - b) % L;
    return Math.min(d, L - d);
  }

  private wrappedForwardDiff(fromS: number, toS: number): number {
    const L = this.world.totalLength;
    let d = (toS - fromS) % L;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    return d;
  }

  private crossedForward(prevS: number, currS: number, targetS: number): boolean {
    const L = this.world.totalLength;
    const step = (currS - prevS + L) % L;
    if (step > 200) return false;
    const dist = (targetS - prevS + L) % L;
    return dist <= step;
  }

  private stepTraffic(dt: number): number {
    const L = this.world.totalLength;
    let closestEmProx = 0;

    for (const actor of this.traffic) {
      if (!actor.bundle.group.visible) continue;
      // AI following distance & braking
      let targetSpeed = actor.cruiseSpeedMs;
      let braking = false;

      if (actor.dir === 1 && !actor.emergency) {
        for (const other of this.traffic) {
          if (other === actor || other.dir !== 1 || !other.bundle.group.visible) continue;
          if (Math.abs(other.laneX - actor.laneX) > 1.8) continue;
          const gap = this.wrappedForwardDiff(actor.s, other.s);
          if (gap > 0 && gap < 34) {
            const safeGap = actor.bundle.length * 0.5 + other.bundle.length * 0.5 + 10;
            if (gap < safeGap + 18) {
              targetSpeed = Math.min(targetSpeed, other.speedMs * 0.92);
              braking = true;
            }
          }
        }
      }

      actor.speedMs = THREE.MathUtils.lerp(actor.speedMs, targetSpeed, Math.min(1, dt * 2.5));
      actor.braking = braking;
      actor.s = (((actor.s + actor.speedMs * actor.dir * dt) % L) + L) % L;

      // Update wheel spin & lights
      actor.wheelAngle += actor.speedMs * dt * 2.4;
      for (const w of actor.bundle.wheels) {
        w.rotation.x = actor.wheelAngle;
      }
      actor.bundle.brakeMat.emissiveIntensity = actor.braking
        ? 2.8
        : this.headlights
          ? 0.95
          : 0.35;
      actor.bundle.headMat.emissiveIntensity = this.headlights ? 1.85 : 0.45;

      // Emergency flashing German blue LED strobes
      if (actor.emergency && actor.bundle.strobeLeft && actor.bundle.strobeRight) {
        const flashPhase = Math.floor(this.elapsedTime * 7.5) % 2 === 0;
        actor.bundle.strobeLeft.color.setHex(flashPhase ? 0x60a5fa : 0x0f172a);
        actor.bundle.strobeRight.color.setHex(!flashPhase ? 0x38bdf8 : 0x0f172a);
        if (actor.bundle.strobeGlow) {
          const distToPlayer = Math.abs(this.wrappedForwardDiff(this.roadS, actor.s));
          actor.bundle.strobeGlow.intensity = distToPlayer < 130 ? (flashPhase ? 16 : 9) : 0;
          if (distToPlayer < 190) {
            const prox = Math.max(0, 1 - distToPlayer / 190);
            if (prox > closestEmProx) closestEmProx = prox;
          }
        }
      }

      // Position & orient on road
      this.world.sampleFrame(actor.s, this.tmpTrfFrame);
      actor.bundle.group.position.set(
        this.tmpTrfFrame.pos.x + this.tmpTrfFrame.right.x * actor.laneX,
        this.tmpTrfFrame.pos.y,
        this.tmpTrfFrame.pos.z + this.tmpTrfFrame.right.z * actor.laneX
      );
      const yaw =
        Math.atan2(this.tmpTrfFrame.tangent.x, this.tmpTrfFrame.tangent.z) +
        (actor.dir === -1 ? Math.PI : 0);
      actor.bundle.group.rotation.set(0, yaw, 0);

      // Player interactions (only while actively driving)
      if (!this.running || this.paused) continue;
      const forwardDiff = this.wrappedForwardDiff(this.roadS, actor.s);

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

      // Simple capsule collision check
      if (this.crashCooldown <= 0 && Math.abs(forwardDiff) < actor.bundle.length * 0.5 + 2.1) {
        const latDiff = Math.abs(this.laneX - actor.laneX);
        if (latDiff < actor.bundle.width * 0.5 + 0.85) {
          this.crashCooldown = 0.75;
          this.crashShake = 0.85;
          this.smoothTimer = 0;
          this.speedMs = Math.max(0, this.speedMs * 0.45);
          this.laneX = Math.max(2.0, Math.min(ROAD_HALF_WIDTH - 1.2, this.laneX + (this.laneX > actor.laneX ? 1.8 : -1.8)));
          autobahnAudio.playCrash();
          this.setNotice('Contact! Keep safe Abstand.', 'warning', 2.2);
        }
      }
    }

    return closestEmProx;
  }

  private updatePlayerLights(): void {
    const intensity = this.headlights ? (this.timeOfDay === 'night' || this.timeOfDay === 'dusk' ? 120 : 28) : 0;
    this.playerHeadSpotL.intensity = intensity;
    this.playerHeadSpotR.intensity = intensity;
  }

  private positionCamera(dt: number): void {
    this.world.sampleFrame(this.roadS, this.tmpFrame);
    const speedKmh = Math.abs(this.speedMs) * 3.6;

    // Slight realistic high-speed cockpit micro-vibration & crash shake
    const vib = speedKmh > 165 ? ((speedKmh - 165) / 220) * 0.012 : 0;
    const shakeX = (Math.random() - 0.5) * (vib + this.crashShake * 0.14);
    const shakeY = (Math.random() - 0.5) * (vib + this.crashShake * 0.1);

    const eyeH = 1.24;
    this.camera.position.set(
      this.tmpFrame.pos.x + this.tmpFrame.right.x * this.laneX + shakeX,
      this.tmpFrame.pos.y + eyeH + shakeY,
      this.tmpFrame.pos.z + this.tmpFrame.right.z * this.laneX
    );

    // Look ahead along road tangent + user freelook yaw
    this.tmpForward.copy(this.tmpFrame.tangent);
    if (Math.abs(this.lookYaw) > 0.001) {
      this.tmpForward.applyAxisAngle(this.tmpUp, this.lookYaw);
    }
    this.tmpLookTarget
      .copy(this.camera.position)
      .addScaledVector(this.tmpForward, 42);
    this.tmpLookTarget.y += this.pitchBounce * 18;
    this.camera.lookAt(this.tmpLookTarget);
    this.camera.rotateZ(this.rollTilt);

    // Dynamic FOV sensation of speed
    const targetFov = 61 + Math.min(15, (speedKmh / 340) * 15);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const region = this.world.regionAtS(this.roadS);
    const meta = AUTOBAHN_REGION_LABELS[region];

    let emergencyAlert: AutobahnHudSnapshot['emergencyAlert'] = null;
    const minimapTraffic: AutobahnMinimapTraffic[] = [];
    for (const actor of this.traffic) {
      if (!actor.bundle.group.visible) continue;
      minimapTraffic.push({
        x: actor.bundle.group.position.x,
        z: actor.bundle.group.position.z,
        emergency: actor.emergency,
        kind: actor.kind,
      });
      if (actor.emergency) {
        const diff = this.wrappedForwardDiff(actor.s, this.roadS); // positive = emergency is behind us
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
      const ahead = (trap.s - this.roadS + this.world.totalLength) % this.world.totalLength;
      if (ahead < 500 && (nearestTrapM === null || ahead < nearestTrapM)) {
        nearestTrapM = Math.round(ahead);
      }
    }

    const yaw = Math.atan2(this.tmpFrame.tangent.x, this.tmpFrame.tangent.z);
    const activeQuest = this.quests.find((q) => q.id === this.activeQuestId) ?? null;

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(Math.abs(this.speedMs) * 3.6),
      rpm: Math.round(this.rpm),
      redlineRpm: this.car.redlineRpm,
      gear: this.gear,
      shiftingMode: this.shiftingMode,
      fuelPct: Math.round(this.fuelPct),
      headlights: this.headlights,
      turnSignal: this.turnSignal,
      regionName: meta.name,
      regionHint: meta.hint,
      distanceKm: Number((this.distanceM / 1000).toFixed(2)),
      activeQuest: activeQuest ? { ...activeQuest } : null,
      availableQuests: this.quests.map((q) => ({ ...q })),
      noticeText: this.noticeText,
      noticeTone: this.noticeTone,
      emergencyAlert,
      nearestTrapM,
      nearGasStation: this.wrappedAbsDist(this.roadS, this.world.gasStationS) < 95,
      playerHeadingRad: yaw,
      playerX: this.camera.position.x,
      playerZ: this.camera.position.z,
      roadS: this.roadS,
      totalRoadLength: this.world.totalLength,
      minimapTraffic,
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
