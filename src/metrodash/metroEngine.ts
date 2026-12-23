import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  METRO_DASH_POWERUP_DURATIONS,
  METRO_DASH_SKINS,
  type MetroDashActivePowerUp,
  type MetroDashHudSnapshot,
  type MetroDashPhase,
  type MetroDashPowerUpKind,
  type MetroDashSkinId,
} from '../types/metrodash';
import { metroDashAudio } from '../utils/metroDashAudio';
import {
  createBarrierModel,
  createBuildingFacadeTexture,
  createCatenaryGantry,
  createHazardStripeTexture,
  createInspectorModel,
  createPowerUpModel,
  createRunnerModel,
  createTrackTexture,
  createTrainModel,
  createWallTexture,
  LANE_WIDTH,
  TRAIN_HEIGHT,
  TRAIN_PALETTES,
  type RunnerRig,
} from './metroModels';

interface ActiveTrain {
  group: THREE.Group;
  lane: number; // -1, 0, 1
  z: number;
  length: number;
  hasRamp: boolean;
  speed: number; // > 0 moves toward player (+Z)
  hornPlayed: boolean;
}

interface ActiveBarrier {
  group: THREE.Group;
  kind: 'jump' | 'slide' | 'full';
  lane: number;
  z: number;
}

interface ActiveCoin {
  mesh: THREE.Mesh;
  lane: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  magnetized: boolean;
}

interface ActivePickup {
  group: THREE.Group;
  kind: MetroDashPowerUpKind;
  lane: number;
  y: number;
  z: number;
  collected: boolean;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface MetroDashEngineCallbacks {
  onHudUpdate: (snapshot: MetroDashHudSnapshot) => void;
  onRunEnd: (result: {
    score: number;
    distanceM: number;
    coinsEarned: number;
    hoverboardsLeft: number;
  }) => { isNewBest: boolean };
}

const TRACK_LENGTH = 220;
const TRACK_REPEAT_Y = 9;
const SPAWN_Z = -158;
const DESPAWN_Z = 22;
const JETPACK_Y = 5.8;
const RAMP_LENGTH = 4.8;
const GRAVITY = 36;
const NORMAL_JUMP_VY = 11.4; // max height = 1.80m -> clears low barriers, cannot reach 2.65m train roof
const SNEAKERS_JUMP_VY = 17.6; // max height = 4.30m -> vaults straight onto train roofs

export class MetroDashEngine {
  private container: HTMLElement;
  private callbacks: MetroDashEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private clockElapsed = 0;
  private hudEmitAccum = 0;

  private trackTex: THREE.CanvasTexture;
  private leftWallTex: THREE.CanvasTexture;
  private rightWallTex: THREE.CanvasTexture;
  private stripeTex: THREE.CanvasTexture;
  private buildingTextures: THREE.CanvasTexture[] = [];

  private runner: RunnerRig;
  private inspector: ReturnType<typeof createInspectorModel>;
  private gantries: THREE.Group[] = [];
  private sideBuildings: THREE.Group[] = [];

  private trains: ActiveTrain[] = [];
  private barriers: ActiveBarrier[] = [];
  private coins: ActiveCoin[] = [];
  private pickups: ActivePickup[] = [];
  private particles: BurstParticle[] = [];

  private coinGeo: THREE.CylinderGeometry;
  private coinMat: THREE.MeshStandardMaterial;
  private particleGeo: THREE.BoxGeometry;

  // Game State
  private phase: MetroDashPhase = 'menu';
  private prevLane = 0;
  private targetLane = 0;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private groundY = 0;
  private onRamp = false;
  private onTrainRoof = false;
  private speed = 22;
  private distanceM = 0;
  private score = 0;
  private coinsEarned = 0;
  private hoverboards = 0;
  private nextSpawnZ = -28;
  private lastRowSpacing = 26;
  private lastPickupSpawnDistM = -100;
  private rollTimer = 0;
  private laneTilt = 0;
  private stumbleTimer = 0;
  private inspectorCloseTimer = 0;
  private invulnTimer = 0;
  private shakeTimer = 0;
  private crashReason: 'train' | 'barrier' | 'caught' | null = null;
  private isNewBest = false;
  private activeSkinId: MetroDashSkinId = 'street-emerald';

  // Power-up timers (seconds remaining)
  private magnetTimer = 0;
  private jetpackTimer = 0;
  private sneakersTimer = 0;
  private multiplierTimer = 0;
  private hoverboardTimer = 0;

  // Track last double-tap time for Hoverboard gesture
  private handleResizeBound: () => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    initialHoverboards: number,
    initialSkinId: MetroDashSkinId,
    callbacks: MetroDashEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.hoverboards = initialHoverboards;
    this.activeSkinId = initialSkinId;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-touch-control', 'true');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88c9f2);
    this.scene.fog = new THREE.Fog(0xa8daf8, 42, 138);

    // Studio RoomEnvironment reflection map for metallic rails, trains & gold coins
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 190);
    this.camera.position.set(0, 5.2, 9.6);
    this.camera.lookAt(0, 2.0, -14);

    // Balanced warm/cool outdoor daylight rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x78716c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e6, 1.85);
    sun.position.set(16, 28, 14);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 85;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.55);
    rim.position.set(-14, 10, -18);
    this.scene.add(rim);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.trackTex = createTrackTexture(maxAniso);
    this.leftWallTex = createWallTexture(maxAniso);
    this.leftWallTex.repeat.set(8, 1);
    this.rightWallTex = createWallTexture(maxAniso);
    this.rightWallTex.repeat.set(8, 1);
    this.stripeTex = createHazardStripeTexture('#facc15', '#18181b', maxAniso);
    this.buildingTextures = [
      createBuildingFacadeTexture('#e7e5e4', '#fef08a', maxAniso),
      createBuildingFacadeTexture('#cbd5e1', '#fde68a', maxAniso),
      createBuildingFacadeTexture('#fecaca', '#fef3c7', maxAniso),
      createBuildingFacadeTexture('#bfdbfe', '#fef9c3', maxAniso),
      createBuildingFacadeTexture('#fde68a', '#ffffff', maxAniso),
    ];

    this.coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16);
    this.coinGeo.rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      metalness: 0.92,
      roughness: 0.18,
    });
    this.particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);

    this.buildEnvironment();

    const skinDef = METRO_DASH_SKINS.find((s) => s.id === this.activeSkinId) ?? METRO_DASH_SKINS[0];
    this.runner = createRunnerModel(skinDef);
    this.scene.add(this.runner.root);

    this.inspector = createInspectorModel();
    this.inspector.root.position.set(0, 0, 3.6);
    this.inspector.root.visible = true;
    this.scene.add(this.inspector.root);

    // Pre-populate scenic starting track view
    this.seedInitialWorld();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = () => this.onResize();
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.handleContextRestoredBound = () => {
      if (!this.disposed) this.startLoop();
    };
    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.emitHud();
    this.startLoop();
  }

  private buildEnvironment(): void {
    const corridorZ = -TRACK_LENGTH / 2 + 28;

    // Track ballast ground bed (width 10.6 matches createTrackTexture UV mapping)
    const trackGeo = new THREE.PlaneGeometry(10.6, TRACK_LENGTH);
    const trackMat = new THREE.MeshStandardMaterial({
      map: this.trackTex,
      roughness: 0.88,
      metalness: 0.12,
    });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.rotation.x = -Math.PI / 2;
    track.position.set(0, 0, corridorZ);
    track.receiveShadow = true;
    this.scene.add(track);

    // Wide outer city ground (extends past fog horizon so nothing floats)
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.95 });
    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(180, TRACK_LENGTH + 80), groundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set(0, -0.06, corridorZ - 12);
    this.scene.add(outerGround);

    // Raised concrete sidewalks flanking both retaining walls
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xb5b0a8, roughness: 0.9 });
    const sidewalkGeo = new THREE.BoxGeometry(5.6, 0.16, TRACK_LENGTH + 16);
    for (const sx of [-8.4, 8.4]) {
      const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sw.position.set(sx, 0.02, corridorZ);
      sw.receiveShadow = true;
      this.scene.add(sw);
    }

    // Painted concrete retaining walls along both flanks with independent scroll UVs
    const leftWallMat = new THREE.MeshStandardMaterial({ map: this.leftWallTex, roughness: 0.86 });
    const rightWallMat = new THREE.MeshStandardMaterial({ map: this.rightWallTex, roughness: 0.86 });
    const wallGeo = new THREE.BoxGeometry(0.6, 3.0, TRACK_LENGTH + 10);
    const leftWall = new THREE.Mesh(wallGeo, leftWallMat);
    leftWall.position.set(-5.6, 1.48, corridorZ);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, rightWallMat);
    rightWall.position.set(5.6, 1.48, corridorZ);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    // Continuous overhead catenary contact wires above each lane (above Jetpack flight!)
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const wireGeo = new THREE.BoxGeometry(0.05, 0.05, TRACK_LENGTH + 10);
    for (const lx of [-LANE_WIDTH, 0, LANE_WIDTH]) {
      const wire = new THREE.Mesh(wireGeo, wireMat);
      wire.position.set(lx, 7.28, corridorZ);
      this.scene.add(wire);
    }

    // Repeating overhead catenary gantries (7 × 24 = 168m exact wrap span)
    for (let z = 0; z > -150; z -= 24) {
      const g = createCatenaryGantry();
      g.position.z = z;
      this.gantries.push(g);
      this.scene.add(g);
    }

    // Side city skyline buildings & street trees seated flush on sidewalks
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 });
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });
    const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });

    for (let i = 0; i < 16; i++) {
      const z = 12 - i * 11;
      for (const side of [-1, 1]) {
        const slot = new THREE.Group();
        const bHeight = 10 + ((i * 7 + (side > 0 ? 3 : 0)) % 14);
        const bWidth = 6.5 + ((i * 3) % 4);
        const bDepth = 9.2;
        const tex = this.buildingTextures[(i + (side > 0 ? 2 : 0)) % this.buildingTextures.length];
        const bMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, bDepth), bMat);
        bMesh.position.set(side * (9.8 + bWidth / 2), bHeight / 2, 0);
        slot.add(bMesh);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 0.35, 0.45, bDepth + 0.35), roofCapMat);
        cap.position.set(side * (9.8 + bWidth / 2), bHeight + 0.2, 0);
        slot.add(cap);

        // Occasional sidewalk tree between wall and building facade
        if (i % 2 === 0) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.8, 7), treeTrunkMat);
          trunk.position.set(side * 7.6, 0.98, 0);
          slot.add(trunk);
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), treeLeafMat);
          crown.position.set(side * 7.6, 2.78, 0);
          slot.add(crown);
        }

        slot.position.z = z;
        this.sideBuildings.push(slot);
        this.scene.add(slot);
      }
    }

    // Distant warm sun disc in sky (behind fogged corridor end)
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(10, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false })
    );
    sunDisc.position.set(24, 36, -182);
    this.scene.add(sunDisc);
  }

  private clearDynamicWorld(): void {
    for (const t of this.trains) this.scene.remove(t.group);
    for (const b of this.barriers) this.scene.remove(b.group);
    for (const c of this.coins) this.scene.remove(c.mesh);
    for (const p of this.pickups) this.scene.remove(p.group);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.trains = [];
    this.barriers = [];
    this.coins = [];
    this.pickups = [];
    this.particles = [];
  }

  private seedInitialWorld(): void {
    this.clearDynamicWorld();
    this.nextSpawnZ = -30;
    while (this.nextSpawnZ > SPAWN_Z) {
      this.spawnPatternRow(this.nextSpawnZ);
      this.nextSpawnZ -= this.lastRowSpacing;
    }
  }

  private spawnCoinLine(lane: number, startZ: number, count: number, y: number, spacing = 2.4): void {
    const x = lane * LANE_WIDTH;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      mesh.position.set(x, y, startZ - i * spacing);
      this.scene.add(mesh);
      this.coins.push({
        mesh,
        lane,
        x,
        y,
        z: startZ - i * spacing,
        collected: false,
        magnetized: false,
      });
    }
  }

  private spawnPickup(lane: number, z: number, y: number): void {
    // Hoverboards are strictly shop-only — never spawn free on the track
    const roll = Math.random();
    let kind: Exclude<MetroDashPowerUpKind, 'hoverboard'>;
    if (roll < 0.28) kind = 'magnet';
    else if (roll < 0.5) kind = 'jetpack';
    else if (roll < 0.76) kind = 'sneakers';
    else kind = 'multiplier';

    const group = createPowerUpModel(kind);
    group.position.set(lane * LANE_WIDTH, y, z);
    this.scene.add(group);
    this.pickups.push({ group, kind, lane, y, z, collected: false });
    this.lastPickupSpawnDistM = this.distanceM;
  }

  private canSpawnPickup(chance: number): boolean {
    if (this.phase !== 'playing') return false;
    if (this.distanceM < 45) return false;
    if (this.distanceM - this.lastPickupSpawnDistM < 95) return false;
    return Math.random() < chance;
  }

  private laneHasParkedHazardAhead(lane: number, fromZ: number): boolean {
    for (const t of this.trains) {
      if (t.lane === lane && t.z + t.length / 2 > fromZ - 4) return true;
    }
    for (const b of this.barriers) {
      if (b.lane === lane && b.z > fromZ - 4) return true;
    }
    return false;
  }

  private spawnPatternRow(z: number): void {
    const lanes = [-1, 0, 1];
    // Shuffle lanes so every row is varied yet guaranteed passable
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const pattern = Math.random();
    const difficulty = Math.min(1, this.distanceM / 1200);

    if (pattern < 0.38) {
      // Trains in 1 or 2 lanes, at least 1 lane always open & clean
      const trainCount = Math.random() < 0.45 + difficulty * 0.25 ? 2 : 1;
      let maxLen = 12;
      for (let i = 0; i < trainCount; i++) {
        const ln = lanes[i];
        const length = 12 + Math.floor(Math.random() * 5);
        if (length > maxLen) maxLen = length;
        const canBeMoving =
          Math.random() < 0.2 + difficulty * 0.18 &&
          !this.laneHasParkedHazardAhead(ln, z);
        const hasRamp = !canBeMoving && i === 0 && Math.random() < 0.62;
        const palette = TRAIN_PALETTES[Math.floor(Math.random() * TRAIN_PALETTES.length)];
        const group = createTrainModel(palette, length, hasRamp, canBeMoving);
        group.position.set(ln * LANE_WIDTH, 0, z - length / 2);
        this.scene.add(group);
        this.trains.push({
          group,
          lane: ln,
          z: z - length / 2,
          length,
          hasRamp,
          speed: canBeMoving ? 8 + difficulty * 6 : 0,
          hornPlayed: false,
        });
        if (hasRamp || Math.random() < 0.45) {
          this.spawnCoinLine(ln, z - 2, Math.min(5, Math.floor(length / 2.8)), TRAIN_HEIGHT + 1.0, 2.5);
        }
      }
      // Coins & pickup in guaranteed open lane
      const openLane = lanes[trainCount];
      if (Math.random() < 0.85) {
        this.spawnCoinLine(openLane, z + 1, 5, 1.05, 2.4);
      }
      if (this.canSpawnPickup(0.06)) {
        this.spawnPickup(openLane, z - 12, 1.25);
      }
      this.lastRowSpacing = maxLen + 14 + Math.random() * 6;
    } else if (pattern < 0.72) {
      // Barriers across 2 lanes (jump/slide/full), 3rd lane open with coins
      const barrierKinds: ('jump' | 'slide' | 'full')[] = ['jump', 'slide', 'full'];
      for (let i = 0; i < 2; i++) {
        const ln = lanes[i];
        const kind = barrierKinds[Math.floor(Math.random() * (i === 0 ? 2 : 3))];
        const group = createBarrierModel(kind, this.stripeTex);
        group.position.set(ln * LANE_WIDTH, 0, z);
        this.scene.add(group);
        this.barriers.push({ group, kind, lane: ln, z });
        if (kind === 'jump') {
          this.spawnCoinLine(ln, z + 2, 3, 2.05, 2.1);
        } else if (kind === 'slide') {
          this.spawnCoinLine(ln, z + 1.5, 3, 0.75, 2.0);
        }
      }
      const openLane = lanes[2];
      this.spawnCoinLine(openLane, z + 2, 5, 1.05, 2.4);
      if (this.canSpawnPickup(0.07)) {
        this.spawnPickup(openLane, z - 10, 1.25);
      }
      this.lastRowSpacing = 21 + Math.random() * 5;
    } else {
      // High-speed 1-train ramp + barrier combo
      const lnTrain = lanes[0];
      const len = 14;
      const palette = TRAIN_PALETTES[Math.floor(Math.random() * TRAIN_PALETTES.length)];
      const trainGroup = createTrainModel(palette, len, true, false);
      trainGroup.position.set(lnTrain * LANE_WIDTH, 0, z - len / 2);
      this.scene.add(trainGroup);
      this.trains.push({
        group: trainGroup,
        lane: lnTrain,
        z: z - len / 2,
        length: len,
        hasRamp: true,
        speed: 0,
        hornPlayed: false,
      });
      this.spawnCoinLine(lnTrain, z - 1, 5, TRAIN_HEIGHT + 1.0, 2.5);

      const lnBar = lanes[1];
      const bKind = Math.random() < 0.5 ? 'jump' : 'slide';
      const barGroup = createBarrierModel(bKind, this.stripeTex);
      barGroup.position.set(lnBar * LANE_WIDTH, 0, z - 4);
      this.scene.add(barGroup);
      this.barriers.push({ group: barGroup, kind: bKind, lane: lnBar, z: z - 4 });

      this.spawnCoinLine(lanes[2], z, 6, 1.05, 2.3);
      if (this.canSpawnPickup(0.08)) {
        this.spawnPickup(lanes[2], z - 12, 1.25);
      }
      this.lastRowSpacing = len + 14 + Math.random() * 6;
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 8): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 9,
        vy: 2.5 + Math.random() * 6.5,
        vz: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
      });
    }
  }

  private spawnJetpackSkyCoins(): void {
    const ln = this.targetLane;
    for (let i = 0; i < 16; i++) {
      const z = -14 - i * 4.2;
      const lanePick = Math.floor(i / 5) % 3 - 1;
      const chosen = i < 4 ? ln : lanePick;
      const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      mesh.position.set(chosen * LANE_WIDTH, JETPACK_Y + 0.5, z);
      this.scene.add(mesh);
      this.coins.push({
        mesh,
        lane: chosen,
        x: chosen * LANE_WIDTH,
        y: JETPACK_Y + 0.5,
        z,
        collected: false,
        magnetized: false,
      });
    }
  }

  public startRun(hoverboardsCount: number, skinId: MetroDashSkinId): void {
    metroDashAudio.unlock();
    this.activeSkinId = skinId;
    const skin = METRO_DASH_SKINS.find((s) => s.id === skinId) ?? METRO_DASH_SKINS[0];
    this.runner.applySkin(skin);

    this.phase = 'playing';
    this.prevLane = 0;
    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.groundY = 0;
    this.onRamp = false;
    this.onTrainRoof = false;
    this.speed = 23;
    this.distanceM = 0;
    this.score = 0;
    this.coinsEarned = 0;
    this.hoverboards = hoverboardsCount;
    this.lastPickupSpawnDistM = 0;
    this.rollTimer = 0;
    this.laneTilt = 0;
    this.stumbleTimer = 0;
    this.inspectorCloseTimer = 5.5;
    this.invulnTimer = 0.8;
    this.shakeTimer = 0;
    this.crashReason = null;
    this.isNewBest = false;
    this.magnetTimer = 0;
    this.jetpackTimer = 0;
    this.sneakersTimer = 0;
    this.multiplierTimer = 0;
    this.hoverboardTimer = 0;

    this.seedInitialWorld();
    metroDashAudio.startMusic();
    this.emitHud();
  }

  public setSkin(skinId: MetroDashSkinId): void {
    this.activeSkinId = skinId;
    const skin = METRO_DASH_SKINS.find((s) => s.id === skinId) ?? METRO_DASH_SKINS[0];
    this.runner.applySkin(skin);
  }

  public setHoverboards(count: number): void {
    this.hoverboards = Math.max(0, Math.min(99, count));
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      metroDashAudio.stopMusic();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      metroDashAudio.startMusic();
      this.lastTs = performance.now();
      this.emitHud();
    }
  }

  public moveLane(dir: -1 | 1): void {
    if (this.phase !== 'playing') return;
    const next = Math.max(-1, Math.min(1, this.targetLane + dir));
    if (next !== this.targetLane) {
      this.prevLane = this.targetLane;
      this.targetLane = next;
      this.laneTilt = -dir * 0.24;
      metroDashAudio.playLaneSwitch();
    }
  }

  public jump(): void {
    if (this.phase !== 'playing') return;
    if (this.jetpackTimer > 0) return;
    const onGround = this.playerY <= this.groundY + 0.14;
    if (onGround) {
      const superJump = this.sneakersTimer > 0;
      this.playerVy = superJump ? SNEAKERS_JUMP_VY : NORMAL_JUMP_VY;
      this.rollTimer = 0;
      this.spawnBurst(this.playerX, this.playerY + 0.1, 0, superJump ? 0x22c55e : 0xe7e5e4, 5);
      metroDashAudio.playJump(superJump);
    }
  }

  public roll(): void {
    if (this.phase !== 'playing') return;
    if (this.jetpackTimer > 0) return;
    // Fast-drop if airborne (classic Subway Surfers snap-down!)
    if (this.playerY > this.groundY + 0.2) {
      this.playerVy = -28;
    }
    this.rollTimer = 0.68;
    metroDashAudio.playRoll();
  }

  public activateHoverboard(): void {
    if (this.phase !== 'playing') return;
    if (this.hoverboardTimer > 0 || this.hoverboards <= 0) return;
    this.hoverboards -= 1;
    this.hoverboardTimer = METRO_DASH_POWERUP_DURATIONS.hoverboard;
    this.spawnBurst(this.playerX, this.playerY + 0.4, 0, 0x38bdf8, 12);
    metroDashAudio.playHoverboardOn();
    this.emitHud();
  }

  private handleCollision(kind: 'train' | 'barrier', sideGlance: boolean): void {
    if (this.invulnTimer > 0 || this.jetpackTimer > 0) return;

    // Hoverboard saves your life and destroys obstacles nearby!
    if (this.hoverboardTimer > 0) {
      this.hoverboardTimer = 0;
      this.invulnTimer = 1.6;
      this.shakeTimer = 0.35;
      this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 0x38bdf8, 18);
      metroDashAudio.playHoverboardBreak();
      this.clearNearbyHazards();
      this.emitHud();
      return;
    }

    if (sideGlance) {
      // Stumble & bounce back to previous lane so player never clips through train!
      this.shakeTimer = 0.28;
      this.targetLane = this.prevLane;
      this.laneTilt = -this.laneTilt * 0.7;
      metroDashAudio.playStumble();
      if (this.inspectorCloseTimer > 0 && this.stumbleTimer > 0) {
        this.triggerGameOver('caught');
        return;
      }
      this.stumbleTimer = 6.0;
      this.inspectorCloseTimer = 6.0;
      this.invulnTimer = 0.65;
      this.emitHud();
      return;
    }

    this.triggerGameOver(kind);
  }

  private clearNearbyHazards(): void {
    for (let i = this.barriers.length - 1; i >= 0; i--) {
      if (Math.abs(this.barriers[i].z) < 16) {
        this.scene.remove(this.barriers[i].group);
        this.barriers.splice(i, 1);
      }
    }
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const t = this.trains[i];
      if (Math.abs(t.z) < t.length / 2 + 12) {
        this.scene.remove(t.group);
        this.trains.splice(i, 1);
      }
    }
  }

  private triggerGameOver(reason: 'train' | 'barrier' | 'caught'): void {
    this.phase = 'gameover';
    this.crashReason = reason;
    this.shakeTimer = 0.45;
    this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 0xef4444, 16);
    metroDashAudio.stopMusic();
    metroDashAudio.playGameOver();

    const saved = this.callbacks.onRunEnd({
      score: Math.round(this.score),
      distanceM: Math.round(this.distanceM),
      coinsEarned: this.coinsEarned,
      hoverboardsLeft: this.hoverboards,
    });
    this.isNewBest = saved.isNewBest;
    this.emitHud();
  }

  private updateSimulation(dt: number): void {
    this.clockElapsed += dt;

    if (this.phase === 'menu') {
      // Heroic live-menu camera angle showcasing the runner, tracks & approaching trains
      const sway = Math.sin(this.clockElapsed * 0.55) * 0.85;
      this.camera.position.set(0.6 + sway, 4.15, 7.6);
      this.camera.lookAt(0, 1.9, -12);
      this.runner.root.position.set(0, 0, 0);
      this.runner.bodyPivot.rotation.set(0, Math.sin(this.clockElapsed * 0.8) * 0.08, 0);
      this.runner.bodyPivot.scale.set(1, 1, 1);
      this.runner.bodyPivot.position.y = 0;
      const stride = Math.sin(this.clockElapsed * 7.5);
      this.runner.leftLeg.rotation.x = stride * 0.52;
      this.runner.rightLeg.rotation.x = -stride * 0.52;
      this.runner.leftArm.rotation.x = -stride * 0.45;
      this.runner.rightArm.rotation.x = stride * 0.45;
      this.runner.hoverboardGroup.visible = false;
      this.runner.jetpackGroup.visible = false;
      this.runner.magnetHalo.visible = false;
      this.runner.leftShoeGlow.visible = false;
      this.runner.rightShoeGlow.visible = false;
      this.inspector.root.position.set(-0.55, 0, 3.3);
      this.inspector.leftLeg.rotation.x = stride * 0.46;
      this.inspector.rightLeg.rotation.x = -stride * 0.46;
      this.inspector.leftArm.rotation.x = -stride * 0.35;
      this.inspector.rightArm.rotation.x = stride * 0.35;
      this.trackTex.offset.y += dt * 0.34;
      this.leftWallTex.offset.x += dt * 0.31;
      this.rightWallTex.offset.x -= dt * 0.31;
      for (const c of this.coins) c.mesh.rotation.y += dt * 2.8;
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Smooth speed escalation
    this.speed = Math.min(48, 23 + this.distanceM * 0.016);
    const travel = this.speed * dt;
    this.distanceM += travel * 0.65;
    const mult = this.multiplierTimer > 0 ? 2 : 1;
    this.score += travel * 1.15 * mult;

    // Timers
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.jetpackTimer > 0) this.jetpackTimer = Math.max(0, this.jetpackTimer - dt);
    if (this.sneakersTimer > 0) this.sneakersTimer = Math.max(0, this.sneakersTimer - dt);
    if (this.multiplierTimer > 0) this.multiplierTimer = Math.max(0, this.multiplierTimer - dt);
    if (this.hoverboardTimer > 0) this.hoverboardTimer = Math.max(0, this.hoverboardTimer - dt);
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.inspectorCloseTimer > 0) this.inspectorCloseTimer = Math.max(0, this.inspectorCloseTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Scroll tracks & both retaining walls seamlessly TOWARD the camera (+Z)
    this.trackTex.offset.y += travel / (TRACK_LENGTH / TRACK_REPEAT_Y);
    this.leftWallTex.offset.x += travel / ((TRACK_LENGTH + 10) / 8);
    this.rightWallTex.offset.x -= travel / ((TRACK_LENGTH + 10) / 8);

    for (const g of this.gantries) {
      g.position.z += travel;
      if (g.position.z > 20) g.position.z -= 168;
    }
    for (const b of this.sideBuildings) {
      b.position.z += travel;
      if (b.position.z > 22) b.position.z -= 176;
    }

    // Smooth horizontal lane glide
    const targetX = this.targetLane * LANE_WIDTH;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 15, dt);
    this.laneTilt = THREE.MathUtils.damp(this.laneTilt, 0, 10, dt);

    // Advance trains & compute support surface height (ground, ramp, or roof!)
    const wasElevated = this.onRamp || this.onTrainRoof;
    let supportY = 0;
    let nowOnRamp = false;
    let nowOnRoof = false;

    for (let i = this.trains.length - 1; i >= 0; i--) {
      const t = this.trains[i];
      let stepZ = travel + t.speed * dt;
      // Keep moving trains from ghosting straight through parked trains ahead in same lane
      if (t.speed > 0) {
        const myFront = t.z + t.length / 2;
        for (const other of this.trains) {
          if (other === t || other.lane !== t.lane) continue;
          const otherBack = other.z - other.length / 2;
          if (otherBack >= myFront && otherBack + travel - (myFront + stepZ) < 1.8) {
            stepZ = travel;
            t.speed = 0;
            break;
          }
        }
      }
      t.z += stepZ;
      t.group.position.z = t.z;

      if (t.speed > 0 && !t.hornPlayed && t.z > -52 && t.z < -28) {
        t.hornPlayed = true;
        metroDashAudio.playTrainHorn();
      }

      const halfL = t.length / 2;
      const frontZ = t.z + halfL;
      const backZ = t.z - halfL;
      const sameLane = Math.abs(this.playerX - t.lane * LANE_WIDTH) < 1.25;

      if (sameLane && this.jetpackTimer <= 0) {
        // Boarding ramp check (+Z ahead of train front)
        if (t.hasRamp && 0 <= frontZ + RAMP_LENGTH + 0.2 && 0 >= frontZ - 0.15) {
          const prog = THREE.MathUtils.clamp((frontZ + RAMP_LENGTH) / RAMP_LENGTH, 0, 1);
          const rampY = prog * TRAIN_HEIGHT;
          if (rampY >= supportY) {
            supportY = rampY;
            nowOnRamp = true;
          }
        }
        // Train body / roof check:
        // Only land on roof if running up a ramp, already on a roof, or jumping with Super-Sneakers!
        if (0 <= frontZ + 0.15 && 0 >= backZ - 0.15) {
          const canStandOnRoof =
            (wasElevated && this.playerY >= TRAIN_HEIGHT - 0.85) ||
            (this.sneakersTimer > 0 && this.playerY >= TRAIN_HEIGHT - 0.55) ||
            this.playerY >= TRAIN_HEIGHT - 0.12;
          if (canStandOnRoof) {
            if (TRAIN_HEIGHT >= supportY) {
              supportY = TRAIN_HEIGHT;
              nowOnRoof = true;
            }
          } else {
            // Side glance vs head-on crash
            const isSideSwipe =
              frontZ > 1.35 && backZ < -0.5 && Math.abs(this.playerX - targetX) > 0.28;
            this.handleCollision('train', isSideSwipe);
          }
        }
      }

      if (backZ > DESPAWN_Z) {
        this.scene.remove(t.group);
        this.trains.splice(i, 1);
      }
    }

    this.groundY = supportY;
    this.onRamp = nowOnRamp;
    this.onTrainRoof = nowOnRoof;

    // Vertical physics (Jetpack hover vs Jump/Gravity)
    if (this.jetpackTimer > 0) {
      this.playerY = THREE.MathUtils.damp(this.playerY, JETPACK_Y, 5.5, dt);
      this.playerVy = 0;
      this.onTrainRoof = true;
    } else {
      this.playerVy -= GRAVITY * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= this.groundY) {
        this.playerY = this.groundY;
        this.playerVy = 0;
      }
    }

    // Advance barriers & collision checks
    for (let i = this.barriers.length - 1; i >= 0; i--) {
      const b = this.barriers[i];
      b.z += travel;
      b.group.position.z = b.z;

      if (
        this.jetpackTimer <= 0 &&
        Math.abs(b.z) < 0.72 &&
        Math.abs(this.playerX - b.lane * LANE_WIDTH) < 1.08
      ) {
        if (b.kind === 'jump' && this.playerY < 0.92) {
          this.handleCollision('barrier', false);
        } else if (b.kind === 'slide' && this.rollTimer <= 0 && this.playerY > -0.2 && this.playerY < 2.2) {
          this.handleCollision('barrier', false);
        } else if (b.kind === 'full' && this.playerY < 2.25) {
          this.handleCollision('barrier', false);
        }
      }

      if (b.z > DESPAWN_Z) {
        this.scene.remove(b.group);
        this.barriers.splice(i, 1);
      }
    }

    // Advance coins + Magnet attraction
    const magnetOn = this.magnetTimer > 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += travel;
      c.mesh.rotation.y += dt * 3.8;

      if (!c.collected) {
        const dx = this.playerX - c.x;
        const dy = this.playerY + 1.1 - c.y;
        const dz = -c.z;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (magnetOn && dz < 16 && dz > -4 && distSq < 180) {
          c.magnetized = true;
        }
        if (c.magnetized) {
          c.x = THREE.MathUtils.damp(c.x, this.playerX, 16, dt);
          c.y = THREE.MathUtils.damp(c.y, this.playerY + 1.1, 16, dt);
          c.z = THREE.MathUtils.damp(c.z, 0, 16, dt);
        }

        c.mesh.position.set(c.x, c.y + Math.sin(this.clockElapsed * 4 + i) * 0.08, c.z);

        if (Math.abs(c.z) < 1.25 && Math.abs(c.x - this.playerX) < 1.25 && Math.abs(c.y - (this.playerY + 1.0)) < 1.55) {
          c.collected = true;
          this.coinsEarned += 1;
          this.score += 10 * mult;
          this.scene.remove(c.mesh);
          this.coins.splice(i, 1);
          metroDashAudio.playCoin();
          continue;
        }
      }

      if (c.z > DESPAWN_Z) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // Advance Power-Up Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += travel;
      p.group.position.set(p.lane * LANE_WIDTH, p.y + Math.sin(this.clockElapsed * 4.5 + i) * 0.16, p.z);
      p.group.rotation.y += dt * 2.4;

      if (
        !p.collected &&
        Math.abs(p.z) < 1.3 &&
        Math.abs(p.lane * LANE_WIDTH - this.playerX) < 1.35 &&
        Math.abs(p.y - (this.playerY + 1.0)) < 2.0
      ) {
        p.collected = true;
        metroDashAudio.playPowerUp();
        this.spawnBurst(this.playerX, this.playerY + 1.2, 0, 0xfacc15, 10);
        if (p.kind === 'magnet') {
          this.magnetTimer = METRO_DASH_POWERUP_DURATIONS.magnet;
        } else if (p.kind === 'jetpack') {
          this.jetpackTimer = METRO_DASH_POWERUP_DURATIONS.jetpack;
          this.spawnJetpackSkyCoins();
        } else if (p.kind === 'sneakers') {
          this.sneakersTimer = METRO_DASH_POWERUP_DURATIONS.sneakers;
        } else if (p.kind === 'multiplier') {
          this.multiplierTimer = METRO_DASH_POWERUP_DURATIONS.multiplier;
        } else if (p.kind === 'hoverboard') {
          this.hoverboards = Math.min(99, this.hoverboards + 1);
        }
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (p.z > DESPAWN_Z) {
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
      }
    }

    // Spawn new endless rows ahead with guaranteed clearance
    this.nextSpawnZ += travel;
    while (this.nextSpawnZ > SPAWN_Z + 12) {
      this.spawnPatternRow(this.nextSpawnZ);
      this.nextSpawnZ -= this.lastRowSpacing;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const s = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.01, s));
    }

    // Animate Runner
    this.runner.root.position.set(this.playerX, this.playerY, 0);
    this.runner.bodyPivot.rotation.z = this.laneTilt;
    this.runner.hoverboardGroup.visible = this.hoverboardTimer > 0;
    this.runner.jetpackGroup.visible = this.jetpackTimer > 0;
    this.runner.magnetHalo.visible = this.magnetTimer > 0;
    this.runner.leftShoeGlow.visible = this.sneakersTimer > 0;
    this.runner.rightShoeGlow.visible = this.sneakersTimer > 0;
    if (this.magnetTimer > 0) {
      this.runner.magnetHalo.rotation.z += dt * 4.5;
    }

    // Invulnerability blink
    this.runner.bodyPivot.visible =
      this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 18) % 2 === 0;

    if (this.rollTimer > 0 && this.jetpackTimer <= 0) {
      this.runner.bodyPivot.scale.set(1.06, 0.52, 1.06);
      this.runner.bodyPivot.rotation.x = 0.25;
      this.runner.bodyPivot.position.y = 0;
    } else {
      this.runner.bodyPivot.scale.set(1, 1, 1);
      this.runner.bodyPivot.rotation.x = this.jetpackTimer > 0 ? 0.22 : 0.08;
      this.runner.bodyPivot.position.y =
        this.hoverboardTimer > 0 ? 0.22 + Math.sin(this.clockElapsed * 8) * 0.05 : 0;
    }

    const stride = Math.sin(this.clockElapsed * (11 + this.speed * 0.25));
    const airborne = this.playerY > this.groundY + 0.25;
    if (airborne || this.hoverboardTimer > 0) {
      this.runner.leftLeg.rotation.x = 0.22;
      this.runner.rightLeg.rotation.x = -0.25;
      this.runner.leftArm.rotation.x = -0.4;
      this.runner.rightArm.rotation.x = 0.35;
    } else {
      this.runner.leftLeg.rotation.x = stride * 0.72;
      this.runner.rightLeg.rotation.x = -stride * 0.72;
      this.runner.leftArm.rotation.x = -stride * 0.65;
      this.runner.rightArm.rotation.x = stride * 0.65;
    }

    // Contact shadow stays planted on support surface underneath player
    this.runner.shadow.position.y = this.groundY - this.playerY + 0.04;
    const shadowScale = THREE.MathUtils.clamp(1 - (this.playerY - this.groundY) * 0.08, 0.38, 1);
    this.runner.shadow.scale.setScalar(shadowScale);

    // Inspector chase positioning
    const targetInspZ = this.inspectorCloseTimer > 0 ? 2.45 : 8.5;
    this.inspector.root.position.z = THREE.MathUtils.damp(this.inspector.root.position.z, targetInspZ, 4, dt);
    this.inspector.root.position.x = THREE.MathUtils.damp(this.inspector.root.position.x, this.playerX * 0.92, 7, dt);
    this.inspector.root.position.y = Math.max(0, this.playerY * 0.15);
    this.inspector.leftLeg.rotation.x = stride * 0.7;
    this.inspector.rightLeg.rotation.x = -stride * 0.7;
    this.inspector.leftArm.rotation.x = -stride * 0.6;
    this.inspector.rightArm.rotation.x = stride * 0.6;

    // Smooth camera choreography + subtle FOV boost + screen shake
    const targetFov = 62 + Math.min(10, (this.speed - 22) * 0.38) + (this.jetpackTimer > 0 ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 * this.shakeTimer : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.35 * this.shakeTimer : 0;
    const camTargetX = this.playerX * 0.58 + shakeX;
    const camTargetY = 5.15 + this.playerY * 0.68 + shakeY;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 8, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 7, dt);
    this.camera.position.z = 9.4;
    this.camera.lookAt(this.playerX * 0.35, 1.85 + this.playerY * 0.45, -14);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const activePowerUps: MetroDashActivePowerUp[] = [];
    if (this.hoverboardTimer > 0) {
      activePowerUps.push({
        kind: 'hoverboard',
        remainingSec: this.hoverboardTimer,
        durationSec: METRO_DASH_POWERUP_DURATIONS.hoverboard,
      });
    }
    if (this.magnetTimer > 0) {
      activePowerUps.push({
        kind: 'magnet',
        remainingSec: this.magnetTimer,
        durationSec: METRO_DASH_POWERUP_DURATIONS.magnet,
      });
    }
    if (this.jetpackTimer > 0) {
      activePowerUps.push({
        kind: 'jetpack',
        remainingSec: this.jetpackTimer,
        durationSec: METRO_DASH_POWERUP_DURATIONS.jetpack,
      });
    }
    if (this.sneakersTimer > 0) {
      activePowerUps.push({
        kind: 'sneakers',
        remainingSec: this.sneakersTimer,
        durationSec: METRO_DASH_POWERUP_DURATIONS.sneakers,
      });
    }
    if (this.multiplierTimer > 0) {
      activePowerUps.push({
        kind: 'multiplier',
        remainingSec: this.multiplierTimer,
        durationSec: METRO_DASH_POWERUP_DURATIONS.multiplier,
      });
    }

    this.callbacks.onHudUpdate({
      phase: this.phase,
      score: Math.round(this.score),
      distanceM: Math.round(this.distanceM),
      coins: this.coinsEarned,
      multiplier: this.multiplierTimer > 0 ? 2 : 1,
      speedKmh: Math.round(this.speed * 2.2),
      hoverboards: this.hoverboards,
      hoverboardActive: this.hoverboardTimer > 0,
      inspectorClose: this.inspectorCloseTimer > 0,
      activePowerUps,
      crashReason: this.crashReason,
      isNewBest: this.isNewBest,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.stopLoop();
    this.lastTs = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.updateSimulation(dt);
      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stopLoop(): void {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    metroDashAudio.stopMusic();
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.trackTex.dispose();
    this.leftWallTex.dispose();
    this.rightWallTex.dispose();
    this.stripeTex.dispose();
    for (const tex of this.buildingTextures) tex.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    this.particleGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
