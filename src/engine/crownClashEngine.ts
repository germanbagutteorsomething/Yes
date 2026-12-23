import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CROWN_CLASH_ARENA_MAP,
  CROWN_CLASH_ARENAS,
  CROWN_CLASH_CARD_MAP,
  DOUBLE_ELIXIR_AT_SEC,
  getLevelScale,
  getTowerStats,
  GRID_HEIGHT,
  GRID_WIDTH,
  LEFT_BRIDGE,
  MATCH_DURATION_SEC,
  MAX_ELIXIR,
  OVERTIME_DURATION_SEC,
  RIGHT_BRIDGE,
  RIVER_BOTTOM,
  RIVER_TOP,
} from '../data/crownClashCards';
import type {
  CrownClashArenaDef,
  CrownClashArenaId,
  CrownClashCardDef,
  CrownClashCardId,
  CrownClashEntity,
  CrownClashFloatingText,
  CrownClashHudSnapshot,
  CrownClashMatchResult,
  CrownClashParticle,
  CrownClashPhase,
  CrownClashProjectile,
  CrownClashSpellFlash,
  CrownClashTeam,
  CrownClashTower,
} from '../types/crownclash';
import { crownClashAudio } from '../utils/crownClashAudio';
import { getRecommendedPixelRatio } from '../utils/mobilePerf';
import {
  type ArenaWorld3D,
  buildArenaWorld3D,
  buildTowerModel3D,
  buildUnitModel3D,
  drawHpCanvas,
  getGlowSpriteTexture,
  gridToWorldX,
  gridToWorldZ,
  isSharedCrownClashTexture,
  type TowerRig3D,
  type UnitRig3D,
  worldToGridX,
  worldToGridZ,
} from './crownClashModels';

export type CrownClashCameraMode = 'angled' | 'overhead';

const AI_DECK_POOL: Record<CrownClashArenaId, CrownClashCardId[]> = {
  courtyard: ['knight', 'archers', 'giant', 'goblins', 'musketeer', 'cannon', 'fireball', 'zap'],
  stonekeep: ['knight', 'minions', 'giant', 'valkyrie', 'wizard', 'skarmy', 'fireball', 'zap'],
  rivercitadel: ['prince', 'hogrider', 'babydragon', 'witch', 'goblins', 'tesla', 'freeze', 'zap'],
  royalsummit: ['golem', 'pekka', 'wizard', 'witch', 'minions', 'tesla', 'freeze', 'fireball'],
};

const ARENA_SKY_CONFIG: Record<
  CrownClashArenaId,
  { sky: number; fog: number; fogDensity: number; sun: number; sunInt: number; hemiSky: number; hemiGround: number }
> = {
  courtyard: {
    sky: 0x97cef2,
    fog: 0xb7dcf2,
    fogDensity: 0.0072,
    sun: 0xfff6dd,
    sunInt: 2.5,
    hemiSky: 0xe3f3ff,
    hemiGround: 0x6f8c3f,
  },
  stonekeep: {
    sky: 0xb8ad9c,
    fog: 0xada291,
    fogDensity: 0.0105,
    sun: 0xffd59e,
    sunInt: 2.1,
    hemiSky: 0xe8dfd0,
    hemiGround: 0x4c4a46,
  },
  rivercitadel: {
    sky: 0x70c7d6,
    fog: 0x92d6c7,
    fogDensity: 0.0092,
    sun: 0xfff4cf,
    sunInt: 2.45,
    hemiSky: 0xcff7f0,
    hemiGround: 0x446d3a,
  },
  royalsummit: {
    sky: 0x8ea9e0,
    fog: 0xbcd0f2,
    fogDensity: 0.0085,
    sun: 0xfff1d6,
    sunInt: 2.35,
    hemiSky: 0xe2eeff,
    hemiGround: 0x5c7288,
  },
};

export interface CrownClashCallbacks {
  onHudUpdate: (hud: CrownClashHudSnapshot) => void;
  onMatchEnd: (result: CrownClashMatchResult) => void;
}

interface FloatSprite3D {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  worldX: number;
  worldY: number;
  worldZ: number;
}

interface SpellEffect3D {
  group: THREE.Group;
  ring: THREE.Mesh;
  bolt?: THREE.Line;
  flash?: THREE.Mesh;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr)) {
        return true;
      }
    }
  } catch {
    // Ignore extension access failures
  }
  return false;
}

function disposeObjectTree(root: THREE.Object3D, skipGeos?: Set<THREE.BufferGeometry>, skipMats?: Set<THREE.Material>): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Sprite;
    if ('geometry' in mesh && mesh.geometry && !skipGeos?.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    if ('material' in mesh && mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) {
        if (skipMats?.has(mat)) continue;
        const std = mat as THREE.MeshStandardMaterial & { map?: THREE.Texture | null; bumpMap?: THREE.Texture | null };
        if (std.map && !isSharedCrownClashTexture(std.map)) std.map.dispose();
        if (std.bumpMap && !isSharedCrownClashTexture(std.bumpMap)) std.bumpMap.dispose();
        mat.dispose();
      }
    }
  });
}

export class CrownClashEngine {
  private container: HTMLElement;
  private callbacks: CrownClashCallbacks;

  // Three.js core
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private isSoftwareGl = false;
  private maxAnisotropy = 1;
  private viewWidth = 420;
  private viewHeight = 620;

  // Arena & dynamic rigs
  private arenaWorld: ArenaWorld3D | null = null;
  private builtArenaId: CrownClashArenaId | null = null;
  private towerRigs = new Map<string, TowerRig3D>();
  private unitRigs = new Map<number, UnitRig3D>();
  private projMeshes = new Map<number, THREE.Group>();
  private floatSprites = new Map<CrownClashFloatingText, FloatSprite3D>();
  private spellEffects = new Map<CrownClashSpellFlash, SpellEffect3D>();
  private particleMeshPool: THREE.InstancedMesh;
  private particleRingGroup = new THREE.Group();
  private ringPool: THREE.Mesh[] = [];

  // Shared immutable geometries & materials for projectiles/particles/overlays
  private sharedGeos = new Set<THREE.BufferGeometry>();
  private sharedMats = new Set<THREE.Material>();
  private arrowGeo: THREE.CylinderGeometry;
  private arrowTipGeo: THREE.ConeGeometry;
  private ballGeo: THREE.SphereGeometry;
  private fireballGeo: THREE.SphereGeometry;
  private particleGeo: THREE.BoxGeometry;
  private ringGeo: THREE.RingGeometry;
  private arrowMat: THREE.MeshStandardMaterial;
  private arrowTipMat: THREE.MeshStandardMaterial;
  private boltMat: THREE.MeshStandardMaterial;
  private cannonBallMat: THREE.MeshStandardMaterial;
  private flameMat: THREE.MeshBasicMaterial;
  private arcaneMat: THREE.MeshBasicMaterial;
  private electricMat: THREE.MeshBasicMaterial;
  private impBoltMat: THREE.MeshBasicMaterial;
  private spellFireballMat: THREE.MeshBasicMaterial;
  private ringMatBase: THREE.MeshBasicMaterial;

  // Deployment guides on ground plane
  private deployOverlayGroup = new THREE.Group();
  private deployOwnQuad: THREE.Mesh;
  private deployLeftPocketQuad: THREE.Mesh;
  private deployRightPocketQuad: THREE.Mesh;
  private deploySpellQuad: THREE.Mesh;
  private cursorRing: THREE.Mesh;
  private cursorFill: THREE.Mesh;
  private cursorMat: THREE.MeshBasicMaterial;
  private cursorFillMat: THREE.MeshBasicMaterial;

  // Scratch objects (allocated once outside RAF loop)
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hitPoint = new THREE.Vector3();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();
  private readonly dummyObj = new THREE.Object3D();

  // Camera state
  private cameraMode: CrownClashCameraMode = 'angled';
  private camPos = new THREE.Vector3(0, 27, 29.5);
  private camLook = new THREE.Vector3(0, 0, 1.0);
  private camTargetPos = new THREE.Vector3(0, 27, 29.5);
  private camTargetLook = new THREE.Vector3(0, 0, 1.0);

  // Loop & pacing
  private rafId: number | null = null;
  private paceTimerId: number | null = null;
  private destroyed = false;
  private lastTs = 0;
  private elapsedVisualTime = 0;
  private hudEmitAccum = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Match configuration
  private phase: CrownClashPhase = 'menu';
  private arena: CrownClashArenaDef = CROWN_CLASH_ARENAS[0];
  private playerDeckConfig: CrownClashCardId[] = [];
  private playerCardLevels: Record<CrownClashCardId, number> = {} as Record<CrownClashCardId, number>;
  private playerKingLevel = 1;

  // Match runtime state
  private matchElapsedSec = 0;
  private timeRemainingSec = MATCH_DURATION_SEC;
  private isOvertime = false;
  private isDoubleElixir = false;
  private doubleElixirTriggered = false;

  private playerElixir = 5;
  private enemyElixir = 5;
  private playerQueue: CrownClashCardId[] = [];
  private playerHand: CrownClashCardId[] = [];
  private enemyQueue: CrownClashCardId[] = [];
  private enemyHand: CrownClashCardId[] = [];
  private selectedHandIndex: number | null = null;

  private nextEntityId = 1;
  private nextProjId = 1;
  private towers: CrownClashTower[] = [];
  private entities: CrownClashEntity[] = [];
  private projectiles: CrownClashProjectile[] = [];
  private particles: CrownClashParticle[] = [];
  private floatTexts: CrownClashFloatingText[] = [];
  private spellFlashes: CrownClashSpellFlash[] = [];

  private playerCrowns = 0;
  private enemyCrowns = 0;
  private aiThinkTimer = 1.6;
  private shakeTimer = 0;
  private shakeMag = 0;

  // Pointer preview in logical grid coords
  private hoverGrid: { x: number; y: number } | null = null;
  private pointerDown = false;

  private readonly maxParticles = 240;
  private readonly maxRings = 24;

  constructor(container: HTMLElement, callbacks: CrownClashCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Probe software GL before creating renderer so antialias / shadows match device capability
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (probeGl) {
      this.isSoftwareGl = detectSoftwareGl(probeGl);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(getRecommendedPixelRatio(this.isSoftwareGl));
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const glCanvas = this.renderer.domElement;
    glCanvas.style.display = 'block';
    glCanvas.style.width = '100%';
    glCanvas.style.height = '100%';
    glCanvas.style.touchAction = 'none';
    glCanvas.setAttribute('data-touch-control', 'true');
    this.container.innerHTML = '';
    this.container.appendChild(glCanvas);

    // Scene & PMREM environment reflections
    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220);

    // Sun + Hemisphere + subtle Rim lighting
    this.hemiLight = new THREE.HemisphereLight(0xdcf0ff, 0x5c7c48, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d4, 2.35);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 4;
      this.sunLight.shadow.camera.far = 75;
      this.sunLight.shadow.camera.left = -15;
      this.sunLight.shadow.camera.right = 15;
      this.sunLight.shadow.camera.top = 22;
      this.sunLight.shadow.camera.bottom = -22;
      this.sunLight.shadow.bias = -0.0006;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xa5d8ff, 0.58);
    this.rimLight.position.set(-18, 14, -22);
    this.scene.add(this.rimLight);

    // Shared geometries & materials
    this.arrowGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.72, 6);
    this.arrowGeo.rotateX(Math.PI / 2);
    this.arrowTipGeo = new THREE.ConeGeometry(0.11, 0.24, 6);
    this.arrowTipGeo.rotateX(Math.PI / 2);
    this.ballGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this.fireballGeo = new THREE.SphereGeometry(0.56, 14, 12);
    this.particleGeo = new THREE.BoxGeometry(1, 1, 1);
    this.ringGeo = new THREE.RingGeometry(0.84, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.arrowMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    this.arrowTipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.85 });
    this.boltMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.55 });
    this.cannonBallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.82 });
    this.flameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    this.arcaneMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    this.electricMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.impBoltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.spellFireballMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.ringMatBase = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });

    this.sharedGeos.add(this.arrowGeo);
    this.sharedGeos.add(this.arrowTipGeo);
    this.sharedGeos.add(this.ballGeo);
    this.sharedGeos.add(this.fireballGeo);
    this.sharedGeos.add(this.particleGeo);
    this.sharedGeos.add(this.ringGeo);

    this.sharedMats.add(this.arrowMat);
    this.sharedMats.add(this.arrowTipMat);
    this.sharedMats.add(this.boltMat);
    this.sharedMats.add(this.cannonBallMat);
    this.sharedMats.add(this.flameMat);
    this.sharedMats.add(this.arcaneMat);
    this.sharedMats.add(this.electricMat);
    this.sharedMats.add(this.impBoltMat);
    this.sharedMats.add(this.spellFireballMat);
    this.sharedMats.add(this.ringMatBase);

    // Instanced particle cube pool
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    this.sharedMats.add(pMat);
    this.particleMeshPool = new THREE.InstancedMesh(this.particleGeo, pMat, this.maxParticles);
    this.particleMeshPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMeshPool.frustumCulled = false;
    this.scene.add(this.particleMeshPool);

    // Expanding ground ring pool
    for (let i = 0; i < this.maxRings; i++) {
      const m = new THREE.Mesh(this.ringGeo, this.ringMatBase.clone());
      m.visible = false;
      m.position.y = 0.08;
      this.particleRingGroup.add(m);
      this.ringPool.push(m);
    }
    this.scene.add(this.particleRingGroup);

    // Deployment ground overlays
    const makeZoneQuad = (w: number, d: number, color: number, opacity: number) => {
      const g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.sharedGeos.add(g);
      this.sharedMats.add(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = 0.04;
      mesh.visible = false;
      this.deployOverlayGroup.add(mesh);
      return mesh;
    };

    const ownD = GRID_HEIGHT - RIVER_BOTTOM;
    this.deployOwnQuad = makeZoneQuad(GRID_WIDTH, ownD, 0x38bdf8, 0.16);
    this.deployOwnQuad.position.set(0, 0.04, gridToWorldZ(RIVER_BOTTOM + ownD / 2));

    this.deployLeftPocketQuad = makeZoneQuad(GRID_WIDTH / 2, RIVER_TOP - 10.2, 0x38bdf8, 0.16);
    this.deployLeftPocketQuad.position.set(
      gridToWorldX(GRID_WIDTH / 4),
      0.04,
      gridToWorldZ((10.2 + RIVER_TOP) / 2)
    );
    this.deployRightPocketQuad = makeZoneQuad(GRID_WIDTH / 2, RIVER_TOP - 10.2, 0x38bdf8, 0.16);
    this.deployRightPocketQuad.position.set(
      gridToWorldX((GRID_WIDTH * 3) / 4),
      0.04,
      gridToWorldZ((10.2 + RIVER_TOP) / 2)
    );
    this.deploySpellQuad = makeZoneQuad(GRID_WIDTH, GRID_HEIGHT, 0xf59e0b, 0.09);
    this.deploySpellQuad.position.set(0, 0.04, 0);

    this.cursorMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cursorFillMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fillGeo = new THREE.CircleGeometry(0.95, 28);
    fillGeo.rotateX(-Math.PI / 2);
    this.sharedGeos.add(fillGeo);
    this.sharedMats.add(this.cursorMat);
    this.sharedMats.add(this.cursorFillMat);

    this.cursorRing = new THREE.Mesh(this.ringGeo, this.cursorMat);
    this.cursorRing.position.y = 0.12;
    this.cursorRing.visible = false;
    this.deployOverlayGroup.add(this.cursorRing);

    this.cursorFill = new THREE.Mesh(fillGeo, this.cursorFillMat);
    this.cursorFill.position.y = 0.09;
    this.cursorFill.visible = false;
    this.deployOverlayGroup.add(this.cursorFill);

    this.scene.add(this.deployOverlayGroup);

    // Build initial arena & towers
    this.rebuildArenaWorld(this.arena);
    this.resetTowers(1, 1);

    this.bindEvents();
    this.updateCanvasSize();
    this.snapCameraToTarget();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleWindowResize);
  }

  private handleWindowResize = (): void => {
    this.updateCanvasSize();
  };

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.paceTimerId !== null) {
      window.clearTimeout(this.paceTimerId);
      this.paceTimerId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    window.removeEventListener('resize', this.handleWindowResize);

    this.clearDynamicVisuals();
    this.disposeArenaWorld();

    for (const r of this.ringPool) {
      (r.material as THREE.Material).dispose();
    }
    this.ringPool = [];

    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    this.sharedGeos.clear();
    this.sharedMats.clear();

    if (this.envTarget) {
      this.envTarget.dispose();
      this.envTarget = null;
    }
    this.scene.environment = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private disposeArenaWorld(): void {
    if (!this.arenaWorld) return;
    this.scene.remove(this.arenaWorld.group);
    for (const t of this.arenaWorld.textures) t.dispose();
    for (const g of this.arenaWorld.geometries) g.dispose();
    for (const m of this.arenaWorld.materials) m.dispose();
    this.arenaWorld = null;
    this.builtArenaId = null;
  }

  private rebuildArenaWorld(arena: CrownClashArenaDef): void {
    if (this.builtArenaId === arena.id && this.arenaWorld) return;
    this.disposeArenaWorld();
    this.arenaWorld = buildArenaWorld3D(arena, this.isSoftwareGl, this.maxAnisotropy);
    this.scene.add(this.arenaWorld.group);
    this.builtArenaId = arena.id;

    const skyCfg = ARENA_SKY_CONFIG[arena.id];
    this.scene.background = new THREE.Color(skyCfg.sky);
    this.scene.fog = new THREE.FogExp2(skyCfg.fog, skyCfg.fogDensity);
    this.sunLight.color.setHex(skyCfg.sun);
    this.sunLight.intensity = skyCfg.sunInt;
    this.hemiLight.color.setHex(skyCfg.hemiSky);
    this.hemiLight.groundColor.setHex(skyCfg.hemiGround);
  }

  private clearTowerRigs(): void {
    for (const rig of this.towerRigs.values()) {
      this.scene.remove(rig.group);
      rig.hpTexture.dispose();
      disposeObjectTree(rig.group, this.sharedGeos, this.sharedMats);
    }
    this.towerRigs.clear();
  }

  private clearDynamicVisuals(): void {
    this.clearTowerRigs();
    for (const rig of this.unitRigs.values()) {
      this.scene.remove(rig.group);
      rig.hpTexture.dispose();
      disposeObjectTree(rig.group, this.sharedGeos, this.sharedMats);
    }
    this.unitRigs.clear();

    for (const grp of this.projMeshes.values()) {
      this.scene.remove(grp);
    }
    this.projMeshes.clear();

    for (const fs of this.floatSprites.values()) {
      this.scene.remove(fs.sprite);
      fs.texture.dispose();
      (fs.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.floatSprites.clear();

    for (const se of this.spellEffects.values()) {
      this.scene.remove(se.group);
      disposeObjectTree(se.group, this.sharedGeos, this.sharedMats);
    }
    this.spellEffects.clear();
  }

  public setCameraMode(mode: CrownClashCameraMode): void {
    this.cameraMode = mode;
    this.recomputeCameraTargets();
  }

  private recomputeCameraTargets(): void {
    const aspect = Math.max(0.45, this.viewWidth / Math.max(1, this.viewHeight));
    // Smoothly pull back on narrow/portrait phones or iPads so full width (-9.5..+9.5) always fits
    const portraitZoom = aspect < 0.72 ? (0.72 / aspect) * 1.12 : aspect < 1.0 ? 1.05 + (1 - aspect) * 0.35 : 1.0;

    if (this.cameraMode === 'overhead') {
      this.camTargetPos.set(0, 39.5 * portraitZoom, 11.8 * portraitZoom);
      this.camTargetLook.set(0, 0, 0.6);
    } else {
      // Classic dramatic Royal Clash angled 3D perspective behind player King Tower
      this.camTargetPos.set(0, 26.8 * portraitZoom, 29.8 * portraitZoom);
      this.camTargetLook.set(0, 0, 1.4);
    }
  }

  private snapCameraToTarget(): void {
    this.recomputeCameraTargets();
    this.camPos.copy(this.camTargetPos);
    this.camLook.copy(this.camTargetLook);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  public updateCanvasSize(): void {
    const cssW = Math.max(220, this.container.clientWidth || 420);
    const cssH = Math.max(280, this.container.clientHeight || 620);
    this.viewWidth = cssW;
    this.viewHeight = cssH;
    this.renderer.setSize(cssW, cssH, false);
    this.camera.aspect = cssW / cssH;
    this.camera.updateProjectionMatrix();
    this.recomputeCameraTargets();
  }

  public clientToGrid(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
    if (!hit) return null;
    const gx = worldToGridX(hit.x);
    const gy = worldToGridZ(hit.z);
    if (gx < 0 || gx > GRID_WIDTH || gy < 0 || gy > GRID_HEIGHT) {
      return null;
    }
    return { x: gx, y: gy };
  }

  public setHoverFromClient(clientX: number, clientY: number, isDown = false): void {
    this.pointerDown = isDown;
    this.hoverGrid = this.clientToGrid(clientX, clientY);
  }

  public clearHover(): void {
    this.hoverGrid = null;
    this.pointerDown = false;
  }

  public selectCard(index: number | null): void {
    if (this.phase !== 'battle') return;
    if (index === null || index < 0 || index >= this.playerHand.length) {
      this.selectedHandIndex = null;
      this.emitHud();
      return;
    }
    if (this.selectedHandIndex === index) {
      this.selectedHandIndex = null;
    } else {
      this.selectedHandIndex = index;
      crownClashAudio.unlock();
      crownClashAudio.playCardSelect();
    }
    this.emitHud();
  }

  public tryDeployAtClient(clientX: number, clientY: number, forcedHandIndex?: number): boolean {
    if (this.phase !== 'battle') return false;
    const idx = forcedHandIndex !== undefined ? forcedHandIndex : this.selectedHandIndex;
    if (idx === null || idx < 0 || idx >= this.playerHand.length) return false;
    const pos = this.clientToGrid(clientX, clientY);
    if (!pos) return false;
    const ok = this.deployCard('player', idx, pos.x, pos.y);
    if (ok) {
      this.selectedHandIndex = null;
      this.hoverGrid = null;
      this.emitHud();
    }
    return ok;
  }

  public startMatch(params: {
    arenaId: CrownClashArenaId;
    deck: CrownClashCardId[];
    cardLevels: Record<CrownClashCardId, number>;
  }): void {
    crownClashAudio.unlock();
    this.arena = CROWN_CLASH_ARENA_MAP.get(params.arenaId) ?? CROWN_CLASH_ARENAS[0];
    this.rebuildArenaWorld(this.arena);
    this.playerDeckConfig = [...params.deck];
    this.playerCardLevels = { ...params.cardLevels };

    let lvlSum = 0;
    for (const id of params.deck) {
      lvlSum += params.cardLevels[id] ?? 1;
    }
    this.playerKingLevel = Math.max(1, Math.round(lvlSum / Math.max(1, params.deck.length)));

    this.clearDynamicVisuals();
    this.resetTowers(this.playerKingLevel, this.arena.aiCardLevel);
    this.entities = [];
    this.projectiles = [];
    this.particles = [];
    this.floatTexts = [];
    this.spellFlashes = [];
    this.playerCrowns = 0;
    this.enemyCrowns = 0;
    this.playerElixir = 5;
    this.enemyElixir = 5;
    this.matchElapsedSec = 0;
    this.timeRemainingSec = MATCH_DURATION_SEC;
    this.isOvertime = false;
    this.isDoubleElixir = false;
    this.doubleElixirTriggered = false;
    this.selectedHandIndex = null;
    this.hoverGrid = null;
    this.aiThinkTimer = 1.9;
    this.shakeTimer = 0;

    const pShuffled = shuffle(this.playerDeckConfig);
    this.playerHand = pShuffled.slice(0, 4);
    this.playerQueue = pShuffled.slice(4);

    const eShuffled = shuffle(AI_DECK_POOL[this.arena.id]);
    this.enemyHand = eShuffled.slice(0, 4);
    this.enemyQueue = eShuffled.slice(4);

    this.phase = 'battle';
    this.updateCanvasSize();
    this.snapCameraToTarget();
    crownClashAudio.playBattleStart();
    this.emitHud();
  }

  public setArenaPreview(arenaId: CrownClashArenaId): void {
    this.arena = CROWN_CLASH_ARENA_MAP.get(arenaId) ?? CROWN_CLASH_ARENAS[0];
    this.rebuildArenaWorld(this.arena);
    if (this.phase === 'menu') {
      this.clearTowerRigs();
      this.resetTowers(1, this.arena.aiCardLevel);
    }
  }

  public setPaused(paused: boolean): void {
    if (this.phase === 'battle' && paused) {
      this.phase = 'paused';
      this.emitHud();
    } else if (this.phase === 'paused' && !paused) {
      this.phase = 'battle';
      this.lastTs = performance.now();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.selectedHandIndex = null;
    this.hoverGrid = null;
    this.clearDynamicVisuals();
    this.entities = [];
    this.projectiles = [];
    this.particles = [];
    this.floatTexts = [];
    this.spellFlashes = [];
    this.resetTowers(1, this.arena.aiCardLevel);
    this.emitHud();
  }

  public setMuted(muted: boolean): void {
    crownClashAudio.setEnabled(!muted);
    this.emitHud();
  }

  private resetTowers(playerLvl: number, enemyLvl: number): void {
    this.clearTowerRigs();
    const mk = (
      team: CrownClashTeam,
      kind: 'king' | 'princess_left' | 'princess_right',
      x: number,
      y: number,
      lvl: number
    ): CrownClashTower => {
      const s = getTowerStats(kind, lvl);
      const id = `${team}_${kind}`;
      const rig = buildTowerModel3D(team, kind, this.isSoftwareGl);
      rig.group.position.set(gridToWorldX(x), 0, gridToWorldZ(y));
      this.scene.add(rig.group);
      this.towerRigs.set(id, rig);
      return {
        id,
        team,
        kind,
        x,
        y,
        hp: s.maxHp,
        maxHp: s.maxHp,
        radius: s.radius,
        range: s.range,
        damage: s.damage,
        attackSpeed: s.attackSpeed,
        cooldown: 0,
        active: kind !== 'king',
        hitFlash: 0,
        turretAngle: team === 'player' ? -Math.PI / 2 : Math.PI / 2,
        destroyed: false,
        recoil: 0,
      };
    };

    this.towers = [
      mk('enemy', 'king', 9, 3.2, enemyLvl),
      mk('enemy', 'princess_left', 3.9, 6.7, enemyLvl),
      mk('enemy', 'princess_right', 14.1, 6.7, enemyLvl),
      mk('player', 'king', 9, 28.8, playerLvl),
      mk('player', 'princess_left', 3.9, 25.3, playerLvl),
      mk('player', 'princess_right', 14.1, 25.3, playerLvl),
    ];
  }

  // ==================== SIMULATION (IDENTICAL GAMEPLAY RULES) ====================

  public isValidDeploySpot(team: CrownClashTeam, card: CrownClashCardDef, gx: number, gy: number): boolean {
    if (card.kind === 'spell') {
      return gx >= 0.4 && gx <= GRID_WIDTH - 0.4 && gy >= 0.4 && gy <= GRID_HEIGHT - 0.4;
    }
    if (gx < 0.8 || gx > GRID_WIDTH - 0.8 || gy < 1.2 || gy > GRID_HEIGHT - 1.2) {
      return false;
    }
    if (gy >= RIVER_TOP - 0.35 && gy <= RIVER_BOTTOM + 0.35) {
      return false;
    }

    const enemyLeftDown = this.isTowerDestroyed('enemy', 'princess_left');
    const enemyRightDown = this.isTowerDestroyed('enemy', 'princess_right');
    const playerLeftDown = this.isTowerDestroyed('player', 'princess_left');
    const playerRightDown = this.isTowerDestroyed('player', 'princess_right');

    if (team === 'player') {
      if (gy < RIVER_BOTTOM) {
        const inLeftPocket = enemyLeftDown && gx < GRID_WIDTH / 2 && gy >= 10.2 && gy < RIVER_TOP;
        const inRightPocket = enemyRightDown && gx >= GRID_WIDTH / 2 && gy >= 10.2 && gy < RIVER_TOP;
        if (!inLeftPocket && !inRightPocket) return false;
      }
    } else {
      if (gy > RIVER_TOP) {
        const inLeftPocket = playerLeftDown && gx < GRID_WIDTH / 2 && gy <= 21.8 && gy > RIVER_BOTTOM;
        const inRightPocket = playerRightDown && gx >= GRID_WIDTH / 2 && gy <= 21.8 && gy > RIVER_BOTTOM;
        if (!inLeftPocket && !inRightPocket) return false;
      }
    }

    for (const t of this.towers) {
      if (t.destroyed) continue;
      if (dist(gx, gy, t.x, t.y) < t.radius + 0.45) {
        return false;
      }
    }
    return true;
  }

  private isTowerDestroyed(team: CrownClashTeam, kind: 'king' | 'princess_left' | 'princess_right'): boolean {
    const t = this.towers.find((tw) => tw.team === team && tw.kind === kind);
    return !t || t.destroyed;
  }

  private deployCard(team: CrownClashTeam, handIdx: number, rawX: number, rawY: number): boolean {
    const hand = team === 'player' ? this.playerHand : this.enemyHand;
    const queue = team === 'player' ? this.playerQueue : this.enemyQueue;
    const cardId = hand[handIdx];
    const card = CROWN_CLASH_CARD_MAP.get(cardId);
    if (!card) return false;

    const elixir = team === 'player' ? this.playerElixir : this.enemyElixir;
    if (elixir < card.cost) {
      if (team === 'player') crownClashAudio.playError();
      return false;
    }

    const gx = clamp(rawX, 0.9, GRID_WIDTH - 0.9);
    const gy = clamp(rawY, 1.0, GRID_HEIGHT - 1.0);
    if (!this.isValidDeploySpot(team, card, gx, gy)) {
      if (team === 'player') crownClashAudio.playError();
      return false;
    }

    if (team === 'player') {
      this.playerElixir = Math.max(0, this.playerElixir - card.cost);
    } else {
      this.enemyElixir = Math.max(0, this.enemyElixir - card.cost);
    }

    const nextCard = queue.shift();
    if (nextCard) {
      hand[handIdx] = nextCard;
      queue.push(cardId);
    }

    const level = team === 'player' ? (this.playerCardLevels[cardId] ?? 1) : this.arena.aiCardLevel;
    const scale = getLevelScale(level);

    if (card.kind === 'spell') {
      this.castSpell(team, card, gx, gy, scale);
    } else {
      this.spawnUnits(team, card, gx, gy, level, scale);
    }

    if (team === 'player') {
      crownClashAudio.playDeploy();
    }
    return true;
  }

  private spawnUnits(
    team: CrownClashTeam,
    card: CrownClashCardDef,
    gx: number,
    gy: number,
    level: number,
    scale: number
  ): void {
    const count = card.count;
    for (let i = 0; i < count; i++) {
      let sx = gx;
      let sy = gy;
      if (count > 1) {
        const ringAngle = (Math.PI * 2 * i) / count + (team === 'player' ? -Math.PI / 2 : Math.PI / 2);
        const spread = count === 2 ? 0.65 : count <= 4 ? 0.85 : 1.15;
        sx = clamp(gx + Math.cos(ringAngle) * spread, 0.9, GRID_WIDTH - 0.9);
        sy = clamp(gy + Math.sin(ringAngle) * (spread * 0.72), 1.0, GRID_HEIGHT - 1.0);
        if (sy > RIVER_TOP - 0.4 && sy < RIVER_BOTTOM + 0.4) {
          sy = team === 'player' ? RIVER_BOTTOM + 0.5 : RIVER_TOP - 0.5;
        }
      }

      const entity: CrownClashEntity = {
        id: this.nextEntityId++,
        team,
        cardId: card.id,
        kind: card.kind === 'building' ? 'building' : 'troop',
        level,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        hp: Math.round(card.hp * scale),
        maxHp: Math.round(card.hp * scale),
        damage: Math.round(card.damage * scale),
        attackSpeed: card.attackSpeed,
        range: card.range,
        moveSpeed: card.moveSpeed,
        radius: card.radius,
        isFlying: card.isFlying,
        canJumpRiver: Boolean(card.canJumpRiver),
        targetType: card.targetType,
        splashRadius: card.splashRadius ?? 0,
        projectileSpeed: card.projectileSpeed ?? 0,
        projectileKind: card.projectileKind,
        cooldown: 0.2,
        attackAnim: 0,
        walkPhase: Math.random() * Math.PI * 2,
        facing: team === 'player' ? -Math.PI / 2 : Math.PI / 2,
        hitFlash: 0,
        stunTimer: 0,
        freezeTimer: 0,
        summonTimer: card.summonIntervalSec ? 1.8 : undefined,
        chargeDist: 0,
        charging: false,
        spawnTimer: card.kind === 'building' ? 0.55 : 0.45,
        lifeTimer: card.lifetimeSec,
        maxLife: card.lifetimeSec,
        jumpProgress: 0,
        jumping: false,
        targetId: null,
      };
      this.entities.push(entity);

      this.particles.push({
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        life: 0.42,
        maxLife: 0.42,
        size: card.radius * 1.4,
        color: team === 'player' ? '#60a5fa' : '#f87171',
        alpha: 0.85,
        kind: 'ring',
        ringMaxRadius: card.radius * 2.2 + 0.35,
      });
    }
  }

  private castSpell(
    team: CrownClashTeam,
    card: CrownClashCardDef,
    gx: number,
    gy: number,
    scale: number
  ): void {
    const damage = Math.round(card.damage * scale);
    const radius = card.spellRadius ?? 2.5;

    if (card.id === 'fireball') {
      const origin = this.towers.find((t) => t.team === team && t.kind === 'king') ?? {
        x: GRID_WIDTH / 2,
        y: team === 'player' ? GRID_HEIGHT - 2.5 : 2.5,
      };
      this.projectiles.push({
        id: this.nextProjId++,
        team,
        kind: 'spell_fireball',
        x: origin.x,
        y: origin.y,
        startX: origin.x,
        startY: origin.y,
        targetX: gx,
        targetY: gy,
        targetEntityId: null,
        progress: 0,
        duration: 0.52,
        damage,
        splashRadius: radius,
        knockback: card.knockback ?? 1.2,
        arcHeight: 8.5,
      });
    } else if (card.id === 'zap') {
      crownClashAudio.playZap();
      this.spellFlashes.push({
        x: gx,
        y: gy,
        radius,
        life: 0.36,
        maxLife: 0.36,
        kind: 'zap',
      });
      this.addShake(0.14, 0.42);
      this.dealAreaDamage(team, gx, gy, radius, damage, true, card.stunSec ?? 0.65, 0.2);
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * 5;
        this.particles.push({
          x: gx,
          y: gy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.28 + Math.random() * 0.16,
          maxLife: 0.44,
          size: 0.18 + Math.random() * 0.16,
          color: i % 2 === 0 ? '#7dd3fc' : '#fef08a',
          alpha: 1,
          kind: 'spark',
        });
      }
    } else if (card.id === 'freeze') {
      crownClashAudio.playZap();
      const freezeDuration = card.freezeSec ?? 3.8;
      this.spellFlashes.push({
        x: gx,
        y: gy,
        radius,
        life: freezeDuration,
        maxLife: freezeDuration,
        kind: 'freeze',
      });
      this.addShake(0.18, 0.32);
      const enemyTeam: CrownClashTeam = team === 'player' ? 'enemy' : 'player';
      for (const e of this.entities) {
        if (e.team !== enemyTeam || e.hp <= 0) continue;
        if (dist(gx, gy, e.x, e.y) <= radius + e.radius) {
          this.damageEntity(e, damage);
          e.freezeTimer = Math.max(e.freezeTimer ?? 0, freezeDuration);
          e.charging = false;
          e.chargeDist = 0;
        }
      }
      const towerDmg = Math.round(damage * 0.36);
      for (const t of this.towers) {
        if (t.team !== enemyTeam || t.destroyed) continue;
        if (dist(gx, gy, t.x, t.y) <= radius + t.radius * 0.8) {
          this.damageTower(t, towerDmg);
          t.freezeTimer = Math.max(t.freezeTimer ?? 0, freezeDuration);
        }
      }
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.4 + Math.random() * 4.5;
        this.particles.push({
          x: gx,
          y: gy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.55 + Math.random() * 0.55,
          maxLife: 1.1,
          size: 0.22 + Math.random() * 0.2,
          color: i % 2 === 0 ? '#e0f2fe' : '#67e8f9',
          alpha: 0.95,
          kind: 'spark',
        });
      }
    }
  }

  private dealAreaDamage(
    team: CrownClashTeam,
    cx: number,
    cy: number,
    radius: number,
    damage: number,
    hitAir: boolean,
    stunSec = 0,
    knockback = 0
  ): void {
    const enemyTeam: CrownClashTeam = team === 'player' ? 'enemy' : 'player';
    for (const e of this.entities) {
      if (e.team !== enemyTeam || e.hp <= 0) continue;
      if (!hitAir && e.isFlying) continue;
      const d = dist(cx, cy, e.x, e.y);
      if (d <= radius + e.radius) {
        this.damageEntity(e, damage);
        if (stunSec > 0) {
          e.stunTimer = Math.max(e.stunTimer, stunSec);
          e.charging = false;
          e.chargeDist = 0;
        }
        if (knockback > 0 && e.kind === 'troop') {
          const ang = d > 0.01 ? Math.atan2(e.y - cy, e.x - cx) : enemyTeam === 'enemy' ? -Math.PI / 2 : Math.PI / 2;
          const kbScale = e.cardId === 'giant' || e.cardId === 'golem' || e.cardId === 'pekka' ? 0.22 : 1;
          e.x = clamp(e.x + Math.cos(ang) * knockback * kbScale, 0.7, GRID_WIDTH - 0.7);
          e.y = clamp(e.y + Math.sin(ang) * knockback * kbScale, 0.9, GRID_HEIGHT - 0.9);
        }
      }
    }

    const towerDmg = Math.round(damage * 0.36);
    for (const t of this.towers) {
      if (t.team !== enemyTeam || t.destroyed) continue;
      if (dist(cx, cy, t.x, t.y) <= radius + t.radius * 0.8) {
        this.damageTower(t, towerDmg);
      }
    }
  }

  private damageEntity(e: CrownClashEntity, amount: number): void {
    if (e.hp <= 0) return;
    e.hp -= amount;
    e.hitFlash = 0.14;
    if (amount >= 100) {
      this.spawnFloatText(e.x, e.y - e.radius - 0.2, `-${amount}`, '#ffffff', 0.34);
    }
    if (e.hp <= 0) {
      e.hp = 0;
      const card = CROWN_CLASH_CARD_MAP.get(e.cardId);
      for (let i = 0; i < 9; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.2 + Math.random() * 3.4;
        this.particles.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.32 + Math.random() * 0.22,
          maxLife: 0.54,
          size: 0.18 + Math.random() * 0.18,
          color: i % 3 === 0 ? '#f8fafc' : (card?.primaryColor ?? '#cbd5e1'),
          alpha: 0.95,
          kind: 'circle',
        });
      }

      // Stone Golem explodes on death & splits into 2 Golemites!
      if (e.cardId === 'golem' && !e.isSubUnit) {
        this.addShake(0.28, 0.58);
        crownClashAudio.playFireballExplosion();
        const blastDmg = Math.round(e.damage * 1.1);
        this.dealAreaDamage(e.team, e.x, e.y, 2.2, blastDmg, true, 0, 0.85);
        this.particles.push({
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          life: 0.42,
          maxLife: 0.42,
          size: 2.2,
          color: '#e879f9',
          alpha: 0.9,
          kind: 'ring',
          ringMaxRadius: 2.4,
        });
        for (const side of [-0.65, 0.65]) {
          this.entities.push({
            id: this.nextEntityId++,
            team: e.team,
            cardId: 'golem',
            kind: 'troop',
            level: e.level,
            x: clamp(e.x + side, 0.9, GRID_WIDTH - 0.9),
            y: e.y,
            vx: 0,
            vy: 0,
            hp: Math.round(e.maxHp * 0.22),
            maxHp: Math.round(e.maxHp * 0.22),
            damage: Math.round(e.damage * 0.28),
            attackSpeed: 0.55,
            range: 1.0,
            moveSpeed: 1.05,
            radius: 0.48,
            isFlying: false,
            canJumpRiver: false,
            targetType: 'buildings',
            splashRadius: 0,
            projectileSpeed: 0,
            cooldown: 0.4,
            attackAnim: 0,
            walkPhase: Math.random() * Math.PI * 2,
            facing: e.facing,
            hitFlash: 0,
            stunTimer: 0,
            freezeTimer: 0,
            isSubUnit: true,
            spawnTimer: 0.35,
            jumpProgress: 0,
            jumping: false,
            targetId: null,
          });
        }
      }
    }
  }

  private damageTower(t: CrownClashTower, amount: number): void {
    if (t.destroyed) return;
    t.hp -= amount;
    t.hitFlash = 0.16;
    if (t.kind === 'king' && !t.active) {
      t.active = true;
    }
    if (amount >= 55) {
      this.spawnFloatText(t.x + (Math.random() - 0.5) * 0.5, t.y - t.radius - 0.15, `-${amount}`, '#fef08a', 0.38);
    }
    if (t.hp <= 0) {
      t.hp = 0;
      t.destroyed = true;
      this.handleTowerDestroyed(t);
    }
  }

  private handleTowerDestroyed(t: CrownClashTower): void {
    const enemyDown = t.team === 'enemy';
    crownClashAudio.playTowerDown(enemyDown);
    this.addShake(0.38, 0.85);

    const king = this.towers.find((tw) => tw.team === t.team && tw.kind === 'king');
    if (king && !king.destroyed) {
      king.active = true;
    }

    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 6;
      this.particles.push({
        x: t.x,
        y: t.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
        size: 0.28 + Math.random() * 0.36,
        color: i % 3 === 0 ? '#f59e0b' : i % 2 === 0 ? '#d6d3d1' : '#57534e',
        alpha: 1,
        kind: i % 4 === 0 ? 'smoke' : 'debris',
      });
    }
    this.spawnFloatText(t.x, t.y - 0.4, enemyDown ? '+1 CROWN!' : 'TOWER LOST', enemyDown ? '#fde047' : '#fca5a5', 0.68);

    if (t.kind === 'king') {
      if (enemyDown) {
        this.playerCrowns = 3;
        this.finishMatch('win');
      } else {
        this.enemyCrowns = 3;
        this.finishMatch('loss');
      }
      return;
    }

    if (enemyDown) {
      this.playerCrowns = Math.min(3, this.playerCrowns + 1);
    } else {
      this.enemyCrowns = Math.min(3, this.enemyCrowns + 1);
    }

    if (this.isOvertime) {
      this.finishMatch(enemyDown ? 'win' : 'loss');
    }
    this.emitHud();
  }

  private finishMatch(outcome: 'win' | 'loss' | 'draw'): void {
    if (this.phase === 'result') return;
    this.phase = 'result';
    this.selectedHandIndex = null;
    this.hoverGrid = null;
    crownClashAudio.playMatchEnd(outcome);

    if (outcome === 'win') {
      for (let i = 0; i < 36; i++) {
        this.particles.push({
          x: GRID_WIDTH / 2 + (Math.random() - 0.5) * 10,
          y: GRID_HEIGHT / 2 + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 7,
          vy: -2 - Math.random() * 6,
          life: 1.4 + Math.random() * 0.8,
          maxLife: 2.2,
          size: 0.32 + Math.random() * 0.18,
          color: i % 3 === 0 ? '#facc15' : i % 2 === 0 ? '#3b82f6' : '#fef3c7',
          alpha: 1,
          kind: 'crown',
        });
      }
    }

    const trophyDelta =
      outcome === 'win'
        ? this.arena.rewardTrophiesWin
        : outcome === 'draw'
          ? 0
          : -this.arena.rewardTrophiesLoss;

    const goldEarned =
      outcome === 'win'
        ? this.arena.rewardGoldWin + this.playerCrowns * 12
        : outcome === 'draw'
          ? this.arena.rewardGoldDraw
          : Math.max(12, this.playerCrowns * 15);

    let chestEarned: CrownClashMatchResult['chestEarned'] = 'none';
    if (outcome === 'win') {
      chestEarned = this.playerCrowns === 3 ? 'golden' : Math.random() < 0.4 ? 'silver' : 'wooden';
    }

    this.emitHud();
    this.callbacks.onMatchEnd({
      outcome,
      playerCrowns: this.playerCrowns,
      enemyCrowns: this.enemyCrowns,
      trophyDelta,
      goldEarned,
      arenaId: this.arena.id,
      durationSec: Math.round(this.matchElapsedSec),
      enemyName: this.arena.aiName,
      chestEarned,
    });
  }

  private addShake(duration: number, mag: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private spawnFloatText(x: number, y: number, text: string, color: string, size = 0.36): void {
    this.floatTexts.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
      size,
    });
  }

  private startLoop(): void {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      if (this.destroyed) return;
      const dt = clamp((ts - this.lastTs) / 1000, 0.001, 0.05);
      this.lastTs = ts;
      this.elapsedVisualTime += dt;

      if (this.phase === 'battle') {
        this.stepSimulation(dt);
      } else {
        this.stepParticles(dt);
      }

      this.syncAndRender3D(dt);

      if (this.isSoftwareGl) {
        this.afterDraw(() => {
          if (!this.destroyed) this.rafId = requestAnimationFrame(tick);
        });
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /** Software-GL frame pacing using WebGL2 fenceSync with capped fallback so headless/low-end stays responsive. */
  private afterDraw(next: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function' && typeof gl.getSyncParameter === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const started = performance.now();
      const poll = () => {
        if (this.destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        if (!sync) {
          next();
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.SIGNALED || performance.now() - started > 80) {
          gl.deleteSync(sync);
          next();
        } else {
          this.paceTimerId = window.setTimeout(poll, 4);
        }
      };
      this.paceTimerId = window.setTimeout(poll, 4);
      return;
    }
    this.paceTimerId = window.setTimeout(next, 60);
  }

  private stepSimulation(dt: number): void {
    this.matchElapsedSec += dt;
    this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (!this.doubleElixirTriggered && (this.isOvertime || this.timeRemainingSec <= DOUBLE_ELIXIR_AT_SEC)) {
      this.doubleElixirTriggered = true;
      this.isDoubleElixir = true;
      crownClashAudio.playDoubleElixir();
      this.spawnFloatText(GRID_WIDTH / 2, GRID_HEIGHT / 2 - 0.5, '2x ELIXIR!', '#e879f9', 0.85);
    }

    if (this.timeRemainingSec <= 0) {
      if (!this.isOvertime) {
        if (this.playerCrowns > this.enemyCrowns) {
          this.finishMatch('win');
          return;
        }
        if (this.enemyCrowns > this.playerCrowns) {
          this.finishMatch('loss');
          return;
        }
        this.isOvertime = true;
        this.timeRemainingSec = OVERTIME_DURATION_SEC;
        this.spawnFloatText(GRID_WIDTH / 2, GRID_HEIGHT / 2 - 0.5, 'OVERTIME!', '#facc15', 0.9);
        crownClashAudio.playDoubleElixir();
      } else {
        const pHp = this.getTotalTowerHp('player');
        const eHp = this.getTotalTowerHp('enemy');
        if (pHp > eHp) this.finishMatch('win');
        else if (eHp > pHp) this.finishMatch('loss');
        else this.finishMatch('draw');
        return;
      }
    }

    const regenRate = this.isDoubleElixir ? 1 / 1.2 : 1 / 2.4;
    this.playerElixir = Math.min(MAX_ELIXIR, this.playerElixir + regenRate * dt);
    this.enemyElixir = Math.min(MAX_ELIXIR, this.enemyElixir + regenRate * dt);

    this.aiThinkTimer -= dt;
    if (this.aiThinkTimer <= 0) {
      this.runEnemyAi();
      this.aiThinkTimer = this.arena.aiThinkSec * (this.isDoubleElixir ? 0.68 : 1) * (0.85 + Math.random() * 0.35);
    }

    this.stepTowers(dt);
    this.stepEntities(dt);
    this.stepProjectiles(dt);
    this.stepParticles(dt);

    this.entities = this.entities.filter((e) => e.hp > 0);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private runEnemyAi(): void {
    const enemyTeam: CrownClashTeam = 'enemy';
    const playerThreats = this.entities.filter((e) => e.team === 'player' && e.hp > 0 && e.y < RIVER_BOTTOM + 2.5);

    const findHandIndex = (ids: CrownClashCardId[]) =>
      this.enemyHand.findIndex((id) => {
        const card = CROWN_CLASH_CARD_MAP.get(id);
        return ids.includes(id) && card && this.enemyElixir >= card.cost;
      });

    if (playerThreats.length >= 3) {
      const spellIdx = findHandIndex(['fireball', 'freeze', 'zap']);
      if (spellIdx !== -1) {
        const sum = playerThreats.reduce((acc, e) => ({ x: acc.x + e.x, y: acc.y + e.y }), { x: 0, y: 0 });
        this.deployCard(enemyTeam, spellIdx, sum.x / playerThreats.length, sum.y / playerThreats.length);
        return;
      }
    }

    if (playerThreats.length > 0) {
      const urgent = [...playerThreats].sort((a, b) => a.y - b.y)[0];
      const defY = clamp(urgent.y - 2.1, 4.8, RIVER_TOP - 0.8);
      const defX = clamp(urgent.x + (Math.random() - 0.5) * 1.4, 2.0, GRID_WIDTH - 2.0);

      if (urgent.cardId === 'giant' || urgent.cardId === 'hogrider' || urgent.cardId === 'golem' || urgent.cardId === 'pekka') {
        const idx = findHandIndex(['tesla', 'cannon', 'pekka', 'skarmy', 'minions', 'goblins', 'knight', 'valkyrie']);
        if (idx !== -1) {
          const id = this.enemyHand[idx];
          const placeX = id === 'cannon' || id === 'tesla' ? 9 + (urgent.x < 9 ? -1.4 : 1.4) : defX;
          const placeY = id === 'cannon' || id === 'tesla' ? 11.4 : defY;
          this.deployCard(enemyTeam, idx, placeX, placeY);
          return;
        }
      }

      if (urgent.isFlying) {
        const antiAirIdx = findHandIndex(['tesla', 'wizard', 'witch', 'musketeer', 'archers', 'babydragon', 'minions', 'fireball']);
        if (antiAirIdx !== -1) {
          this.deployCard(enemyTeam, antiAirIdx, defX, Math.min(defY, 10.5));
          return;
        }
      }

      const counterIdx = findHandIndex(['valkyrie', 'wizard', 'witch', 'pekka', 'knight', 'archers', 'musketeer', 'minions', 'goblins', 'skarmy']);
      if (counterIdx !== -1 && (urgent.y < 14 || this.enemyElixir >= 6)) {
        this.deployCard(enemyTeam, counterIdx, defX, defY);
        return;
      }
    }

    const threshold = this.isDoubleElixir ? 5.5 : 7.0;
    if (this.enemyElixir >= threshold) {
      const laneLeft = Math.random() < 0.5;
      const laneX = laneLeft ? LEFT_BRIDGE.cx : RIGHT_BRIDGE.cx;
      const tankIdx = findHandIndex(['golem', 'giant', 'pekka', 'prince', 'hogrider', 'knight', 'babydragon', 'valkyrie']);
      if (tankIdx !== -1) {
        const cardId = this.enemyHand[tankIdx];
        const pushY = cardId === 'hogrider' ? RIVER_TOP - 1.1 : cardId === 'giant' || cardId === 'golem' ? 7.6 : 10.6;
        this.deployCard(enemyTeam, tankIdx, laneX + (Math.random() - 0.5) * 0.9, pushY);
        return;
      }
      const supIdx = findHandIndex(['wizard', 'witch', 'musketeer', 'archers', 'minions', 'goblins']);
      if (supIdx !== -1) {
        this.deployCard(enemyTeam, supIdx, laneX, 9.2);
      }
    }
  }

  private stepTowers(dt: number): void {
    for (const t of this.towers) {
      if (t.destroyed) continue;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 5);
      if ((t.freezeTimer ?? 0) > 0) {
        t.freezeTimer = Math.max(0, (t.freezeTimer ?? 0) - dt);
        continue;
      }
      if (!t.active) continue;

      t.cooldown = Math.max(0, t.cooldown - dt);
      const enemyTeam: CrownClashTeam = t.team === 'player' ? 'enemy' : 'player';
      let best: CrownClashEntity | null = null;
      let bestDist = t.range;
      for (const e of this.entities) {
        if (e.team !== enemyTeam || e.hp <= 0) continue;
        const d = dist(t.x, t.y, e.x, e.y) - e.radius;
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }

      if (best) {
        t.turretAngle = Math.atan2(best.y - t.y, best.x - t.x);
        if (t.cooldown <= 0) {
          t.cooldown = 1 / t.attackSpeed;
          t.recoil = 1;
          this.projectiles.push({
            id: this.nextProjId++,
            team: t.team,
            kind: t.kind === 'king' ? 'cannonball' : 'arrow',
            x: t.x,
            y: t.y - 0.35,
            startX: t.x,
            startY: t.y - 0.35,
            targetX: best.x,
            targetY: best.y,
            targetEntityId: best.id,
            progress: 0,
            duration: Math.max(0.14, dist(t.x, t.y, best.x, best.y) / 14),
            damage: t.damage,
            splashRadius: 0,
            knockback: 0,
            arcHeight: t.kind === 'king' ? 1.8 : 1.35,
          });
        }
      }
    }
  }

  private findTarget(e: CrownClashEntity): {
    kind: 'entity' | 'tower';
    x: number;
    y: number;
    radius: number;
    entity?: CrownClashEntity;
    tower?: CrownClashTower;
  } | null {
    const enemyTeam: CrownClashTeam = e.team === 'player' ? 'enemy' : 'player';
    let bestEntity: CrownClashEntity | null = null;
    let bestDist = e.kind === 'building' ? e.range : 5.4;

    if (e.targetType !== 'buildings') {
      for (const other of this.entities) {
        if (other.team !== enemyTeam || other.hp <= 0) continue;
        if (e.targetType === 'ground' && other.isFlying) continue;
        if (e.targetType === 'air' && !other.isFlying) continue;
        const d = dist(e.x, e.y, other.x, other.y) - other.radius;
        if (d < bestDist) {
          bestDist = d;
          bestEntity = other;
        }
      }
    } else {
      for (const other of this.entities) {
        if (other.team !== enemyTeam || other.hp <= 0 || other.kind !== 'building') continue;
        const d = dist(e.x, e.y, other.x, other.y) - other.radius;
        if (d < 6.4) {
          bestDist = d;
          bestEntity = other;
        }
      }
    }

    if (bestEntity) {
      return {
        kind: 'entity',
        x: bestEntity.x,
        y: bestEntity.y,
        radius: bestEntity.radius,
        entity: bestEntity,
      };
    }

    if (e.kind === 'building') {
      return null;
    }

    let bestTower: CrownClashTower | null = null;
    let bestTowerDist = Infinity;
    for (const t of this.towers) {
      if (t.team !== enemyTeam || t.destroyed) continue;
      const d = dist(e.x, e.y, t.x, t.y);
      if (d < bestTowerDist) {
        bestTowerDist = d;
        bestTower = t;
      }
    }
    if (bestTower) {
      return {
        kind: 'tower',
        x: bestTower.x,
        y: bestTower.y,
        radius: bestTower.radius,
        tower: bestTower,
      };
    }
    return null;
  }

  private stepEntities(dt: number): void {
    for (let i = 0; i < this.entities.length; i++) {
      const a = this.entities[i];
      if (a.hp <= 0 || a.kind === 'building') continue;
      for (let j = i + 1; j < this.entities.length; j++) {
        const b = this.entities[j];
        if (b.hp <= 0 || b.kind === 'building' || a.isFlying !== b.isFlying) continue;
        const minDist = a.radius + b.radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.001 && d < minDist) {
          const push = (minDist - d) * 0.45 * dt * 10;
          const nx = dx / d;
          const ny = dy / d;
          a.x = clamp(a.x - nx * push, 0.7, GRID_WIDTH - 0.7);
          a.y = clamp(a.y - ny * push, 0.9, GRID_HEIGHT - 0.9);
          b.x = clamp(b.x + nx * push, 0.7, GRID_WIDTH - 0.7);
          b.y = clamp(b.y + ny * push, 0.9, GRID_HEIGHT - 0.9);
        }
      }
    }

    for (const e of this.entities) {
      if (e.hp <= 0) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 3.8);

      if (e.kind === 'building' && e.lifeTimer !== undefined) {
        e.lifeTimer -= dt;
        const decayDmg = (e.maxHp / (e.maxLife ?? 30)) * dt;
        e.hp -= decayDmg;
        if (e.lifeTimer <= 0 || e.hp <= 0) {
          e.hp = 0;
          continue;
        }
      }

      if (e.spawnTimer > 0) {
        e.spawnTimer -= dt;
        continue;
      }

      if ((e.freezeTimer ?? 0) > 0) {
        e.freezeTimer = Math.max(0, (e.freezeTimer ?? 0) - dt);
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        continue;
      }

      // Grave Witch periodically summons 3 skeletons!
      if (e.cardId === 'witch' && e.summonTimer !== undefined) {
        e.summonTimer -= dt;
        if (e.summonTimer <= 0) {
          e.summonTimer = CROWN_CLASH_CARD_MAP.get('witch')?.summonIntervalSec ?? 6.5;
          const skCard = CROWN_CLASH_CARD_MAP.get('skarmy')!;
          const scale = getLevelScale(e.level);
          const fwdY = e.team === 'player' ? -1.1 : 1.1;
          for (const dx of [-0.65, 0, 0.65]) {
            this.entities.push({
              id: this.nextEntityId++,
              team: e.team,
              cardId: 'skarmy',
              kind: 'troop',
              level: e.level,
              x: clamp(e.x + dx, 0.8, GRID_WIDTH - 0.8),
              y: clamp(e.y + fwdY, 1.0, GRID_HEIGHT - 1.0),
              vx: 0,
              vy: 0,
              hp: Math.round(skCard.hp * scale),
              maxHp: Math.round(skCard.hp * scale),
              damage: Math.round(skCard.damage * scale),
              attackSpeed: skCard.attackSpeed,
              range: skCard.range,
              moveSpeed: skCard.moveSpeed,
              radius: skCard.radius,
              isFlying: false,
              canJumpRiver: false,
              targetType: 'ground',
              splashRadius: 0,
              projectileSpeed: 0,
              cooldown: 0.25,
              attackAnim: 0,
              walkPhase: Math.random() * Math.PI * 2,
              facing: e.facing,
              hitFlash: 0,
              stunTimer: 0,
              freezeTimer: 0,
              spawnTimer: 0.3,
              jumpProgress: 0,
              jumping: false,
              targetId: null,
            });
          }
          this.particles.push({
            x: e.x,
            y: clamp(e.y + fwdY * 0.6, 1.0, GRID_HEIGHT - 1.0),
            vx: 0,
            vy: 0,
            life: 0.38,
            maxLife: 0.38,
            size: 1.5,
            color: '#e879f9',
            alpha: 0.85,
            kind: 'ring',
            ringMaxRadius: 1.9,
          });
        }
      }

      e.cooldown = Math.max(0, e.cooldown - dt);

      const target = this.findTarget(e);
      if (!target) continue;

      const dToTarget = dist(e.x, e.y, target.x, target.y);
      const effectiveDist = dToTarget - target.radius;

      if (effectiveDist <= e.range && !e.jumping) {
        e.facing = Math.atan2(target.y - e.y, target.x - e.x);
        if (e.cooldown <= 0) {
          e.cooldown = 1 / e.attackSpeed;
          e.attackAnim = 1;
          this.performEntityAttack(e, target);
        }
        continue;
      }

      if (e.kind === 'building') continue;

      let destX = target.x;
      let destY = target.y;

      const needsCrossSouthToNorth = e.y >= RIVER_BOTTOM - 0.1 && target.y <= RIVER_TOP + 0.1;
      const needsCrossNorthToSouth = e.y <= RIVER_TOP + 0.1 && target.y >= RIVER_BOTTOM - 0.1;
      const crossingRiver = needsCrossSouthToNorth || needsCrossNorthToSouth;

      if (crossingRiver && !e.isFlying) {
        if (e.canJumpRiver && !e.jumping) {
          const nearBank = needsCrossSouthToNorth ? e.y <= RIVER_BOTTOM + 0.65 : e.y >= RIVER_TOP - 0.65;
          if (nearBank) {
            e.jumping = true;
            e.jumpProgress = 0;
          }
        } else if (!e.canJumpRiver) {
          const dLeft = Math.abs(e.x - LEFT_BRIDGE.cx);
          const dRight = Math.abs(e.x - RIGHT_BRIDGE.cx);
          const bridge = dLeft <= dRight ? LEFT_BRIDGE : RIGHT_BRIDGE;
          const onBridgeX = e.x >= bridge.xMin + 0.25 && e.x <= bridge.xMax - 0.25;
          if (!onBridgeX) {
            destX = bridge.cx;
            destY = needsCrossSouthToNorth ? RIVER_BOTTOM + 0.2 : RIVER_TOP - 0.2;
          } else {
            destX = bridge.cx;
            destY = needsCrossSouthToNorth ? RIVER_TOP - 0.8 : RIVER_BOTTOM + 0.8;
          }
        }
      }

      const ang = Math.atan2(destY - e.y, destX - e.x);
      e.facing = ang;

      if (e.jumping) {
        e.jumpProgress += dt * 2.1;
        const jumpDirY = e.team === 'player' ? -1 : 1;
        e.y += jumpDirY * (2.6 / 0.48) * dt;
        if (e.jumpProgress >= 1) {
          e.jumping = false;
          e.jumpProgress = 0;
          e.y = e.team === 'player' ? RIVER_TOP - 0.45 : RIVER_BOTTOM + 0.45;
        }
      } else {
        const effSpeed = e.moveSpeed * (e.charging ? 1.62 : 1.0);
        const stepLen = effSpeed * dt;
        let nextX = e.x + Math.cos(ang) * stepLen;
        let nextY = e.y + Math.sin(ang) * stepLen;

        // Prince charge buildup while sprinting uninterrupted
        if (e.cardId === 'prince') {
          e.chargeDist = (e.chargeDist ?? 0) + stepLen;
          if (!e.charging && e.chargeDist >= 2.8) {
            e.charging = true;
          }
        }

        if (!e.isFlying && nextY > RIVER_TOP - 0.15 && nextY < RIVER_BOTTOM + 0.15) {
          const onLeft = nextX >= LEFT_BRIDGE.xMin && nextX <= LEFT_BRIDGE.xMax;
          const onRight = nextX >= RIGHT_BRIDGE.xMin && nextX <= RIGHT_BRIDGE.xMax;
          if (!onLeft && !onRight) {
            nextY = e.y >= (RIVER_TOP + RIVER_BOTTOM) / 2 ? RIVER_BOTTOM + 0.15 : RIVER_TOP - 0.15;
          }
        }

        for (const t of this.towers) {
          if (t.destroyed || e.isFlying) continue;
          const td = dist(nextX, nextY, t.x, t.y);
          const minR = t.radius + e.radius;
          if (td < minR && td > 0.001) {
            nextX = t.x + ((nextX - t.x) / td) * minR;
            nextY = t.y + ((nextY - t.y) / td) * minR;
          }
        }

        e.x = clamp(nextX, 0.7, GRID_WIDTH - 0.7);
        e.y = clamp(nextY, 0.9, GRID_HEIGHT - 0.9);
      }

      e.walkPhase += dt * (e.moveSpeed * (e.charging ? 7.8 : 5.2));
    }
  }

  private performEntityAttack(
    e: CrownClashEntity,
    target: {
      kind: 'entity' | 'tower';
      x: number;
      y: number;
      radius: number;
      entity?: CrownClashEntity;
      tower?: CrownClashTower;
    }
  ): void {
    if (e.projectileSpeed > 0 && e.projectileKind) {
      this.projectiles.push({
        id: this.nextProjId++,
        team: e.team,
        kind: e.projectileKind,
        x: e.x,
        y: e.y,
        startX: e.x,
        startY: e.y,
        targetX: target.x,
        targetY: target.y,
        targetEntityId: target.kind === 'entity' ? target.entity?.id ?? null : target.tower?.id ?? null,
        progress: 0,
        duration: Math.max(0.12, dist(e.x, e.y, target.x, target.y) / e.projectileSpeed),
        damage: e.damage,
        splashRadius: e.splashRadius,
        knockback: 0,
        arcHeight: e.projectileKind === 'arrow' ? 1.2 : e.projectileKind === 'flame' ? 0.55 : 0.35,
      });
      return;
    }

    if (e.splashRadius > 0) {
      crownClashAudio.playHit(true);
      this.particles.push({
        x: e.x,
        y: e.y,
        vx: 0,
        vy: 0,
        life: 0.24,
        maxLife: 0.24,
        size: e.splashRadius,
        color: '#fb923c',
        alpha: 0.75,
        kind: 'ring',
        ringMaxRadius: e.splashRadius,
      });
      const enemyTeam: CrownClashTeam = e.team === 'player' ? 'enemy' : 'player';
      for (const o of this.entities) {
        if (o.team !== enemyTeam || o.hp <= 0 || o.isFlying) continue;
        if (dist(e.x, e.y, o.x, o.y) <= e.splashRadius + o.radius) {
          this.damageEntity(o, e.damage);
        }
      }
      for (const t of this.towers) {
        if (t.team !== enemyTeam || t.destroyed) continue;
        if (dist(e.x, e.y, t.x, t.y) <= e.splashRadius + t.radius) {
          this.damageTower(t, e.damage);
        }
      }
      return;
    }

    let hitDmg = e.damage;
    if (e.charging) {
      hitDmg = Math.round(e.damage * 2.0);
      e.charging = false;
      e.chargeDist = 0;
      this.spawnFloatText(target.x, target.y - 0.6, 'CHARGE!', '#fde047', 0.45);
      this.addShake(0.14, 0.3);
    }
    crownClashAudio.playHit(e.cardId === 'giant' || e.cardId === 'hogrider' || e.cardId === 'pekka' || e.cardId === 'golem');
    if (target.kind === 'entity' && target.entity) {
      this.damageEntity(target.entity, hitDmg);
    } else if (target.kind === 'tower' && target.tower) {
      this.damageTower(target.tower, hitDmg);
    }
  }

  private stepProjectiles(dt: number): void {
    const alive: CrownClashProjectile[] = [];
    for (const p of this.projectiles) {
      p.progress += dt / Math.max(0.05, p.duration);
      if (p.kind !== 'spell_fireball' && typeof p.targetEntityId === 'number') {
        const tgt = this.entities.find((e) => e.id === p.targetEntityId && e.hp > 0);
        if (tgt) {
          p.targetX = tgt.x;
          p.targetY = tgt.y;
        }
      }

      const t = clamp(p.progress, 0, 1);
      // Store linear X/Y in grid space; vertical arc is added strictly in 3D world Y!
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.y = p.startY + (p.targetY - p.startY) * t;

      if (p.kind === 'spell_fireball' || p.kind === 'flame') {
        if (Math.random() < 0.72) {
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: (Math.random() - 0.5) * 0.9,
            vy: (Math.random() - 0.5) * 0.9,
            life: 0.22,
            maxLife: 0.22,
            size: p.kind === 'spell_fireball' ? 0.42 : 0.22,
            color: Math.random() < 0.5 ? '#f97316' : '#facc15',
            alpha: 0.85,
            kind: 'circle',
          });
        }
      }

      if (p.progress >= 1) {
        if (p.kind === 'spell_fireball') {
          crownClashAudio.playFireballExplosion();
          this.addShake(0.3, 0.72);
          this.spellFlashes.push({
            x: p.targetX,
            y: p.targetY,
            radius: p.splashRadius,
            life: 0.45,
            maxLife: 0.45,
            kind: 'fireball',
          });
          this.dealAreaDamage(p.team, p.targetX, p.targetY, p.splashRadius, p.damage, true, 0, p.knockback);
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 1.5 + Math.random() * 5.2;
            this.particles.push({
              x: p.targetX,
              y: p.targetY,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              life: 0.35 + Math.random() * 0.35,
              maxLife: 0.7,
              size: 0.28 + Math.random() * 0.34,
              color: i % 3 === 0 ? '#facc15' : i % 2 === 0 ? '#ea580c' : '#57534e',
              alpha: 0.95,
              kind: i % 3 === 2 ? 'smoke' : 'circle',
            });
          }
        } else if (p.splashRadius > 0) {
          this.dealAreaDamage(p.team, p.targetX, p.targetY, p.splashRadius, p.damage, true);
          this.particles.push({
            x: p.targetX,
            y: p.targetY,
            vx: 0,
            vy: 0,
            life: 0.28,
            maxLife: 0.28,
            size: p.splashRadius,
            color: '#fb923c',
            alpha: 0.75,
            kind: 'ring',
            ringMaxRadius: p.splashRadius,
          });
        } else {
          if (typeof p.targetEntityId === 'number') {
            const tgt = this.entities.find((e) => e.id === p.targetEntityId && e.hp > 0);
            if (tgt) this.damageEntity(tgt, p.damage);
          } else if (typeof p.targetEntityId === 'string') {
            const tw = this.towers.find((w) => w.id === p.targetEntityId && !w.destroyed);
            if (tw) this.damageTower(tw, p.damage);
          }
        }
      } else {
        alive.push(p);
      }
    }
    this.projectiles = alive;
  }

  private stepParticles(dt: number): void {
    this.particles = this.particles.filter((pt) => {
      pt.life -= dt;
      if (pt.life <= 0) return false;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 'crown') {
        pt.vy += 6 * dt;
      }
      return true;
    });

    this.floatTexts = this.floatTexts.filter((ft) => {
      ft.life -= dt;
      ft.y -= dt * 0.45;
      return ft.life > 0;
    });

    this.spellFlashes = this.spellFlashes.filter((sf) => {
      sf.life -= dt;
      return sf.life > 0;
    });
  }

  private getTotalTowerHp(team: CrownClashTeam): number {
    let sum = 0;
    for (const t of this.towers) {
      if (t.team === team && !t.destroyed) sum += t.hp;
    }
    return Math.round(sum);
  }

  private emitHud(): void {
    const pLeft = !this.isTowerDestroyed('player', 'princess_left');
    const pRight = !this.isTowerDestroyed('player', 'princess_right');
    const pKing = !this.isTowerDestroyed('player', 'king');
    const eLeft = !this.isTowerDestroyed('enemy', 'princess_left');
    const eRight = !this.isTowerDestroyed('enemy', 'princess_right');
    const eKing = !this.isTowerDestroyed('enemy', 'king');

    this.callbacks.onHudUpdate({
      phase: this.phase,
      timeRemainingSec: Math.ceil(this.timeRemainingSec),
      isOvertime: this.isOvertime,
      isDoubleElixir: this.isDoubleElixir,
      playerElixir: this.playerElixir,
      maxElixir: MAX_ELIXIR,
      playerCrowns: this.playerCrowns,
      enemyCrowns: this.enemyCrowns,
      enemyName: this.arena.aiName,
      arenaId: this.arena.id,
      hand: [...this.playerHand],
      nextCard: this.playerQueue[0] ?? this.playerHand[0],
      selectedHandIndex: this.selectedHandIndex,
      playerTowersAlive: { king: pKing, left: pLeft, right: pRight },
      enemyTowersAlive: { king: eKing, left: eLeft, right: eRight },
      playerTowerHpTotal: this.getTotalTowerHp('player'),
      enemyTowerHpTotal: this.getTotalTowerHp('enemy'),
      muted: !crownClashAudio.isEnabled(),
    });
  }

  // ==================== THREE.JS SYNC & RENDER ====================

  private syncAndRender3D(dt: number): void {
    const t = this.elapsedVisualTime;

    // River flow, banner flutter & flickering medieval torch braziers
    if (this.arenaWorld) {
      for (const r of this.arenaWorld.riverRipples) {
        const mat = r.material as THREE.MeshPhysicalMaterial;
        if (mat.map) mat.map.offset.x = (t * 0.14) % 1;
      }
      this.arenaWorld.banners.forEach((flag, idx) => {
        flag.rotation.y = Math.sin(t * 3.1 + idx * 1.4) * 0.24;
      });
      this.arenaWorld.torches.forEach((torch) => {
        const flicker = 0.88 + Math.sin(t * 14 + torch.phase) * 0.14 + Math.cos(t * 23 + torch.phase) * 0.08;
        torch.flame.scale.set(flicker, 0.85 + flicker * 0.35, flicker);
        torch.glow.scale.setScalar(1.65 + flicker * 0.35);
      });
    }

    // Gentle living orbit sway on menu screen while keeping crisp battle lock in match
    const swayX = this.phase === 'menu' ? Math.sin(t * 0.22) * 3.2 : 0;
    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, this.camTargetPos.x + swayX, 5.5, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, this.camTargetPos.y, 5.5, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, this.camTargetPos.z, 5.5, dt);
    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, this.camTargetLook.x, 6.0, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, this.camTargetLook.y, 6.0, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, this.camTargetLook.z, 6.0, dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeMag * 2;
      shakeY = (Math.random() - 0.5) * this.shakeMag * 1.6;
    }
    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);

    this.syncTowers3D(t);
    this.syncUnits3D(t);
    this.syncProjectiles3D();
    this.syncParticles3D();
    this.syncSpellEffects3D();
    this.syncFloatSprites3D(dt);
    this.syncDeployOverlay3D(t);

    this.renderer.render(this.scene, this.camera);
  }

  private syncTowers3D(t: number): void {
    for (const tw of this.towers) {
      const rig = this.towerRigs.get(tw.id);
      if (!rig) continue;

      rig.intactGroup.visible = !tw.destroyed;
      rig.rubbleGroup.visible = tw.destroyed;
      rig.hpSprite.visible = !tw.destroyed;

      if (!tw.destroyed) {
        if (rig.crownMesh) {
          rig.crownMesh.rotation.y = t * (tw.active ? 1.4 : 0.45);
          rig.crownMesh.position.y = (tw.active ? 4.95 : 4.78) + Math.sin(t * 2.2) * 0.08;
        }
        if (rig.bannerMesh) {
          rig.bannerMesh.rotation.x = Math.sin(t * 3.0 + tw.x) * 0.08;
        }
        if (rig.turretPivot) {
          if (tw.kind === 'king') {
            rig.turretPivot.visible = tw.active;
          }
          const dx = Math.cos(tw.turretAngle);
          const dz = Math.sin(tw.turretAngle);
          rig.turretPivot.rotation.y = Math.atan2(dx, dz);
          const rec = tw.recoil * 0.24;
          rig.turretPivot.position.x = -dx * rec;
          rig.turretPivot.position.z = -dz * rec;
        }

        const hitEmissive = tw.hitFlash > 0 ? 0.55 : 0;
        for (const m of rig.bodyMats) {
          m.emissive.setHex(hitEmissive > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = hitEmissive;
        }
        rig.iceShell.visible = (tw.freezeTimer ?? 0) > 0;

        const label = `${Math.ceil(tw.hp)}`;
        if (label !== rig.lastHpText) {
          rig.lastHpText = label;
          drawHpCanvas(rig.hpCanvas, rig.hpTexture, tw.team, tw.hp / tw.maxHp, label);
        }
      }
    }
  }

  private syncUnits3D(t: number): void {
    const seen = new Set<number>();

    for (const e of this.entities) {
      seen.add(e.id);
      let rig = this.unitRigs.get(e.id);
      if (!rig) {
        rig = buildUnitModel3D(e.cardId, e.team, this.isSoftwareGl, Boolean(e.isSubUnit));
        this.scene.add(rig.group);
        this.unitRigs.set(e.id, rig);
      }

      const wx = gridToWorldX(e.x);
      const wz = gridToWorldZ(e.y);
      const jumpArc = e.jumping ? Math.sin(e.jumpProgress * Math.PI) * 2.15 : 0;
      const hoverBob = e.isFlying ? Math.sin(t * 5.0 + e.id) * 0.22 : 0;
      const spawnScale = e.spawnTimer > 0 ? 0.65 + (1 - e.spawnTimer / 0.5) * 0.35 : 1;

      rig.group.position.set(wx, jumpArc + hoverBob, wz);
      rig.group.scale.setScalar(spawnScale);

      // Pin soft contact shadow cleanly onto ground plane even while jumping or flying
      rig.shadowDisc.position.y = -(jumpArc + hoverBob) + 0.025;
      const shScale = Math.max(0.55, 1.0 - (jumpArc + (e.isFlying ? 1.1 : 0)) * 0.14);
      rig.shadowDisc.scale.setScalar(shScale);

      const dx = Math.cos(e.facing);
      const dz = Math.sin(e.facing);
      rig.bodyGroup.rotation.y = Math.atan2(dx, dz);

      const frozen = (e.freezeTimer ?? 0) > 0;
      const stride = frozen ? 0 : Math.sin(e.walkPhase);
      if (!e.isFlying && e.kind === 'troop') {
        rig.bodyGroup.position.y = Math.abs(stride) * 0.09;
        rig.bodyGroup.rotation.z = stride * 0.05;
      } else {
        rig.bodyGroup.position.y = 0;
        rig.bodyGroup.rotation.z = 0;
      }

      if (rig.leftWing && rig.rightWing && !frozen) {
        const flap = Math.sin(t * (e.cardId === 'minions' ? 19 : 14) + e.id) * 0.58;
        rig.leftWing.rotation.z = flap;
        rig.rightWing.rotation.z = -flap;
      }

      if (rig.weaponPivot && !frozen) {
        if (e.cardId === 'valkyrie') {
          rig.weaponPivot.rotation.y = e.attackAnim > 0 ? (1 - e.attackAnim) * Math.PI * 4 : t * 0.6;
        } else {
          rig.weaponPivot.rotation.x = e.attackAnim > 0 ? Math.sin(e.attackAnim * Math.PI) * 0.95 : 0;
        }
      }

      if (rig.spinHalo) {
        const mat = rig.spinHalo.material as THREE.MeshBasicMaterial;
        mat.opacity = e.attackAnim > 0 ? e.attackAnim * 0.85 : 0;
        rig.spinHalo.scale.setScalar(0.85 + (1 - e.attackAnim) * 0.35);
      }

      if (rig.chargeHalo) {
        const mat = rig.chargeHalo.material as THREE.MeshBasicMaterial;
        mat.opacity = e.charging ? 0.68 + Math.sin(t * 16) * 0.2 : 0;
        if (e.charging) rig.chargeHalo.scale.setScalar(1.0 + Math.sin(t * 16) * 0.12);
      }

      if (rig.glowSprite) {
        const gPulse = 0.88 + Math.sin(t * 7 + e.id) * 0.16;
        rig.glowSprite.scale.setScalar(e.cardId === 'tesla' && e.attackAnim > 0 ? 2.15 : gPulse * (e.cardId === 'tesla' ? 1.5 : 1.05));
      }

      rig.stunRing.visible = e.stunTimer > 0;
      if (rig.stunRing.visible) {
        rig.stunRing.rotation.z = t * 9;
      }
      rig.iceShell.visible = frozen;

      const hitOn = e.hitFlash > 0;
      for (const m of rig.bodyMats) {
        m.emissive.setHex(hitOn ? 0xffffff : 0x000000);
        m.emissiveIntensity = hitOn ? 0.65 : 0;
      }

      const hpRatio = clamp(e.hp / e.maxHp, 0, 1);
      const showHp = e.kind === 'building' || hpRatio < 0.995;
      rig.hpSprite.visible = showHp;
      if (showHp && Math.abs(hpRatio - rig.lastHpRatio) > 0.015) {
        rig.lastHpRatio = hpRatio;
        drawHpCanvas(rig.hpCanvas, rig.hpTexture, e.team, hpRatio, '');
      }
    }

    // Remove dead units
    for (const [id, rig] of this.unitRigs) {
      if (!seen.has(id)) {
        this.scene.remove(rig.group);
        rig.hpTexture.dispose();
        disposeObjectTree(rig.group, this.sharedGeos, this.sharedMats);
        this.unitRigs.delete(id);
      }
    }
  }

  private syncProjectiles3D(): void {
    const seen = new Set<number>();

    for (const p of this.projectiles) {
      seen.add(p.id);
      let grp = this.projMeshes.get(p.id);
      if (!grp) {
        grp = new THREE.Group();
        if (p.kind === 'arrow') {
          const shaft = new THREE.Mesh(this.arrowGeo, this.arrowMat);
          const tip = new THREE.Mesh(this.arrowTipGeo, this.arrowTipMat);
          tip.position.z = 0.42;
          grp.add(shaft, tip);
        } else if (p.kind === 'bolt') {
          const shaft = new THREE.Mesh(this.arrowGeo, this.boltMat);
          shaft.scale.set(1.2, 1.2, 0.85);
          grp.add(shaft);
        } else if (p.kind === 'cannonball') {
          grp.add(new THREE.Mesh(this.ballGeo, this.cannonBallMat));
        } else if (p.kind === 'flame') {
          const fl = new THREE.Mesh(this.ballGeo, this.flameMat);
          fl.scale.setScalar(1.25);
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: getGlowSpriteTexture(),
              color: 0xfb923c,
              transparent: true,
              opacity: 0.72,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.scale.setScalar(1.45);
          grp.add(fl, halo);
        } else if (p.kind === 'arcane') {
          const orb = new THREE.Mesh(this.ballGeo, this.arcaneMat);
          orb.scale.setScalar(0.95);
          grp.add(orb);
        } else if (p.kind === 'electric') {
          const shaft = new THREE.Mesh(this.arrowGeo, this.electricMat);
          shaft.scale.set(1.4, 1.4, 1.15);
          grp.add(shaft);
        } else if (p.kind === 'impbolt') {
          const imp = new THREE.Mesh(this.ballGeo, this.impBoltMat);
          imp.scale.setScalar(0.75);
          grp.add(imp);
        } else {
          const fb = new THREE.Mesh(this.fireballGeo, this.spellFireballMat);
          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: getGlowSpriteTexture(),
              color: 0xf97316,
              transparent: true,
              opacity: 0.88,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.scale.setScalar(2.6);
          grp.add(fb, halo);
        }
        this.scene.add(grp);
        this.projMeshes.set(p.id, grp);
      }

      const tNorm = clamp(p.progress, 0, 1);
      const baseH = p.kind === 'spell_fireball' ? 3.2 : p.kind === 'cannonball' ? 3.6 : p.kind === 'flame' ? 2.1 : 1.4;
      const yWorld = baseH * (1 - tNorm) + 0.65 * tNorm + Math.sin(tNorm * Math.PI) * p.arcHeight;
      grp.position.set(gridToWorldX(p.x), yWorld, gridToWorldZ(p.y));

      const dx = p.targetX - p.startX;
      const dz = p.targetY - p.startY;
      grp.rotation.y = Math.atan2(dx, dz);
      if (p.kind === 'spell_fireball') {
        const pulse = 0.92 + Math.sin(this.elapsedVisualTime * 24) * 0.14;
        grp.scale.setScalar(pulse);
      }
    }

    for (const [id, grp] of this.projMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(grp);
        grp.traverse((obj) => {
          if (obj instanceof THREE.Sprite) {
            obj.material.dispose();
          }
        });
        this.projMeshes.delete(id);
      }
    }
  }

  private syncParticles3D(): void {
    let cubeIdx = 0;
    let ringIdx = 0;

    for (const pt of this.particles) {
      const ratio = clamp(pt.life / pt.maxLife, 0, 1);
      if (pt.kind === 'ring') {
        if (ringIdx >= this.maxRings) continue;
        const rm = this.ringPool[ringIdx++];
        rm.visible = true;
        const r = Math.max(0.15, (pt.ringMaxRadius ?? pt.size * 2) * (1 - ratio * 0.72));
        rm.position.set(gridToWorldX(pt.x), 0.09, gridToWorldZ(pt.y));
        rm.scale.setScalar(r);
        const mat = rm.material as THREE.MeshBasicMaterial;
        mat.color.set(pt.color);
        mat.opacity = ratio * pt.alpha;
        continue;
      }

      if (cubeIdx >= this.maxParticles) continue;
      const wx = gridToWorldX(pt.x);
      const wz = gridToWorldZ(pt.y);
      const wy =
        pt.kind === 'smoke'
          ? 0.4 + (1 - ratio) * 3.0
          : pt.kind === 'crown'
            ? 2.0 + Math.sin(ratio * Math.PI) * 4.5
            : pt.kind === 'spark'
              ? 0.9 + (1 - ratio) * 1.4
              : 0.4 + (1 - ratio) * 1.8;

      this.dummyObj.position.set(wx, wy, wz);
      const s = pt.size * (pt.kind === 'smoke' ? 1.2 + (1 - ratio) * 0.8 : Math.max(0.12, ratio));
      this.dummyObj.scale.set(s, s, s);
      this.dummyObj.rotation.set(this.elapsedVisualTime * 2 + cubeIdx, cubeIdx * 0.7, 0);
      this.dummyObj.updateMatrix();
      this.particleMeshPool.setMatrixAt(cubeIdx, this.dummyObj.matrix);
      this.scratchColor.set(pt.color);
      this.particleMeshPool.setColorAt(cubeIdx, this.scratchColor);
      cubeIdx++;
    }

    this.particleMeshPool.count = cubeIdx;
    this.particleMeshPool.instanceMatrix.needsUpdate = true;
    if (this.particleMeshPool.instanceColor) {
      this.particleMeshPool.instanceColor.needsUpdate = true;
    }

    for (let i = ringIdx; i < this.maxRings; i++) {
      this.ringPool[i].visible = false;
    }
  }

  private syncSpellEffects3D(): void {
    const active = new Set(this.spellFlashes);

    for (const sf of this.spellFlashes) {
      let eff = this.spellEffects.get(sf);
      if (!eff) {
        const group = new THREE.Group();
        group.position.set(gridToWorldX(sf.x), 0.14, gridToWorldZ(sf.y));
        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({
            color: sf.kind === 'zap' ? 0x7dd3fc : sf.kind === 'freeze' ? 0x67e8f9 : 0xf97316,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
          })
        );
        group.add(ring);

        let bolt: THREE.Line | undefined;
        let flash: THREE.Mesh | undefined;

        if (sf.kind === 'zap') {
          const pts = [
            new THREE.Vector3((Math.random() - 0.5) * 1.1, 14, (Math.random() - 0.5) * 0.8),
            new THREE.Vector3(-0.6, 8.8, 0.25),
            new THREE.Vector3(0.55, 4.2, -0.2),
            new THREE.Vector3(0, 0.1, 0),
          ];
          const bGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const bMat = new THREE.LineBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 1 });
          bolt = new THREE.Line(bGeo, bMat);
          group.add(bolt);
        } else if (sf.kind === 'freeze') {
          const discGeo = new THREE.CircleGeometry(sf.radius, 28);
          discGeo.rotateX(-Math.PI / 2);
          const discMat = new THREE.MeshBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
          });
          flash = new THREE.Mesh(discGeo, discMat);
          flash.position.y = 0.04;
          group.add(flash);
        } else {
          const fGeo = new THREE.SphereGeometry(sf.radius * 0.62, 16, 12);
          const fMat = new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
          });
          flash = new THREE.Mesh(fGeo, fMat);
          flash.position.y = 0.6;
          group.add(flash);
        }

        this.scene.add(group);
        eff = { group, ring, bolt, flash };
        this.spellEffects.set(sf, eff);
      }

      const ratio = clamp(sf.life / sf.maxLife, 0, 1);
      eff.ring.scale.setScalar(
        sf.kind === 'freeze'
          ? sf.radius
          : Math.max(0.25, sf.radius * (1.05 - ratio * 0.22))
      );
      (eff.ring.material as THREE.MeshBasicMaterial).opacity = sf.kind === 'freeze' ? Math.min(0.85, ratio * 1.4) : ratio * 0.9;
      if (eff.bolt) {
        (eff.bolt.material as THREE.LineBasicMaterial).opacity = ratio;
      }
      if (eff.flash) {
        if (sf.kind === 'freeze') {
          (eff.flash.material as THREE.MeshBasicMaterial).opacity = Math.min(0.4, ratio * 0.7);
        } else {
          const fs = 0.65 + (1 - ratio) * 0.75;
          eff.flash.scale.setScalar(fs);
          (eff.flash.material as THREE.MeshBasicMaterial).opacity = ratio * 0.7;
        }
      }
    }

    for (const [sf, eff] of this.spellEffects) {
      if (!active.has(sf)) {
        this.scene.remove(eff.group);
        disposeObjectTree(eff.group, this.sharedGeos, this.sharedMats);
        this.spellEffects.delete(sf);
      }
    }
  }

  private syncFloatSprites3D(dt: number): void {
    const active = new Set(this.floatTexts);

    for (const ft of this.floatTexts) {
      let fs = this.floatSprites.get(ft);
      if (!fs) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.font = '800 32px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(15,23,42,0.92)';
          ctx.strokeText(ft.text, 128, 32);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, 128, 32);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        const w = ft.size * 6.2;
        sprite.scale.set(w, w * 0.25, 1);
        sprite.renderOrder = 30;
        this.scene.add(sprite);
        fs = {
          sprite,
          canvas,
          texture,
          worldX: gridToWorldX(ft.x),
          worldY: 2.6,
          worldZ: gridToWorldZ(ft.y),
        };
        this.floatSprites.set(ft, fs);
      }

      fs.worldY += dt * 1.65;
      fs.sprite.position.set(fs.worldX, fs.worldY, fs.worldZ);
      (fs.sprite.material as THREE.SpriteMaterial).opacity = clamp(ft.life / ft.maxLife, 0, 1);
    }

    for (const [ft, fs] of this.floatSprites) {
      if (!active.has(ft)) {
        this.scene.remove(fs.sprite);
        fs.texture.dispose();
        (fs.sprite.material as THREE.SpriteMaterial).dispose();
        this.floatSprites.delete(ft);
      }
    }
  }

  private syncDeployOverlay3D(t: number): void {
    const showZones = this.phase === 'battle' && this.selectedHandIndex !== null;
    if (!showZones) {
      this.deployOwnQuad.visible = false;
      this.deployLeftPocketQuad.visible = false;
      this.deployRightPocketQuad.visible = false;
      this.deploySpellQuad.visible = false;
      this.cursorRing.visible = false;
      this.cursorFill.visible = false;
      return;
    }

    const cardId = this.playerHand[this.selectedHandIndex!];
    const card = CROWN_CLASH_CARD_MAP.get(cardId);
    if (!card) return;

    const pulse = 0.14 + Math.sin(t * 5) * 0.04;
    if (card.kind === 'spell') {
      this.deploySpellQuad.visible = true;
      (this.deploySpellQuad.material as THREE.MeshBasicMaterial).opacity = pulse * 0.65;
      this.deployOwnQuad.visible = false;
      this.deployLeftPocketQuad.visible = false;
      this.deployRightPocketQuad.visible = false;
    } else {
      this.deploySpellQuad.visible = false;
      this.deployOwnQuad.visible = true;
      (this.deployOwnQuad.material as THREE.MeshBasicMaterial).opacity = pulse;
      this.deployLeftPocketQuad.visible = this.isTowerDestroyed('enemy', 'princess_left');
      this.deployRightPocketQuad.visible = this.isTowerDestroyed('enemy', 'princess_right');
      (this.deployLeftPocketQuad.material as THREE.MeshBasicMaterial).opacity = pulse;
      (this.deployRightPocketQuad.material as THREE.MeshBasicMaterial).opacity = pulse;
    }

    if (this.hoverGrid) {
      const valid = this.isValidDeploySpot('player', card, this.hoverGrid.x, this.hoverGrid.y);
      const affordable = this.playerElixir >= card.cost;
      const radius =
        card.kind === 'spell'
          ? card.spellRadius ?? 2.5
          : Math.max(0.85, card.count > 1 ? 1.35 : card.radius + 0.35);
      const wx = gridToWorldX(this.hoverGrid.x);
      const wz = gridToWorldZ(this.hoverGrid.y);
      const colorHex = valid && affordable ? 0xfde047 : 0xef4444;
      this.cursorMat.color.setHex(colorHex);
      this.cursorFillMat.color.setHex(colorHex);
      this.cursorRing.position.set(wx, 0.12, wz);
      this.cursorRing.scale.setScalar(radius);
      this.cursorRing.visible = true;
      this.cursorFill.position.set(wx, 0.08, wz);
      this.cursorFill.scale.setScalar(radius * (this.pointerDown ? 1.05 : 1.0));
      this.cursorFill.visible = true;
      // Keep vector helper touched cleanly
      this.scratchVecA.set(wx, 0, wz);
    } else {
      this.cursorRing.visible = false;
      this.cursorFill.visible = false;
    }
  }
}
