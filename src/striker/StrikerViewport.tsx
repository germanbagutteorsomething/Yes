import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getRecommendedPixelRatio } from '../utils/mobilePerf';
import {
  STRIKER_BALLS,
  STRIKER_DIFFICULTIES,
  type DiveZone,
  type KickOutcome,
  type KickTelemetry,
  type StrikerBallId,
  type StrikerCameraMode,
  type StrikerDifficulty,
  type StrikerHudSnapshot,
  type StrikerMatchSummary,
  type StrikerMode,
  type StrikerPhase,
  type StrikerStadiumTheme,
  type StrikerTurnRole,
} from '../types/striker';
import { strikerAudio } from '../utils/strikerAudio';
import {
  applyNetImpulse,
  BALL_RADIUS,
  buildFootballRig,
  buildGoalkeeperRig,
  buildStrikerStadiumWorld,
  buildWallDefenderRig,
  createContactShadowTexture,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  poseGoalkeeper,
  stepNetPhysics,
  type WallDefenderRig,
} from './strikerModels';

export interface StrikerViewportCommand {
  type: 'dive' | 'replay' | 'pass-ready';
  zone?: DiveZone;
  nonce: number;
}

interface StrikerViewportProps {
  mode: StrikerMode;
  difficulty: StrikerDifficulty;
  stadiumTheme: StrikerStadiumTheme;
  ballId: StrikerBallId;
  cameraMode: StrikerCameraMode;
  soundEnabled: boolean;
  runNonce: number;
  command: StrikerViewportCommand | null;
  onHudUpdate: (hud: StrikerHudSnapshot) => void;
  onMatchFinished: (summary: StrikerMatchSummary) => void;
}

// Module-scope reusable math helpers (zero allocations inside render loop)
const _scratchV1 = new THREE.Vector3();
const _scratchV2 = new THREE.Vector3();
const _scratchCross = new THREE.Vector3();
const _scratchCamPos = new THREE.Vector3();
const _scratchCamLook = new THREE.Vector3();
const _scratchDummy = new THREE.Object3D();
const _scratchQuat = new THREE.Quaternion();
const _scratchAxis = new THREE.Vector3();

const MAGNUS_COEFF = 0.044;
const DRAG_COEFF = 0.0175;
const GRAVITY = 9.81;

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

interface ComputedShotPlan {
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  speedKmh: number;
  powerPct: number;
  curvePct: number;
  liftPct: number;
}

function getZoneCoordinates(zone: DiveZone): { x: number; y: number } {
  switch (zone) {
    case 'top-left':
      return { x: -2.45, y: 1.78 };
    case 'bottom-left':
      return { x: -2.55, y: 0.56 };
    case 'top-right':
      return { x: 2.45, y: 1.78 };
    case 'bottom-right':
      return { x: 2.55, y: 0.56 };
    case 'center':
    default:
      return { x: 0, y: 1.15 };
  }
}

export const StrikerViewport: React.FC<StrikerViewportProps> = ({
  mode,
  difficulty,
  stadiumTheme,
  ballId,
  cameraMode,
  soundEnabled,
  runNonce,
  command,
  onHudUpdate,
  onMatchFinished,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const onHudRef = useRef(onHudUpdate);
  onHudRef.current = onHudUpdate;
  const onFinishRef = useRef(onMatchFinished);
  onFinishRef.current = onMatchFinished;
  const commandRef = useRef<StrikerViewportCommand | null>(command);
  commandRef.current = command;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const diffSpec =
      STRIKER_DIFFICULTIES.find((d) => d.id === difficulty) ?? STRIKER_DIFFICULTIES[1];
    const ballSpec = STRIKER_BALLS.find((b) => b.id === ballId) ?? STRIKER_BALLS[0];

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
    const isNightLike =
      stadiumTheme === 'night-floodlights' ||
      stadiumTheme === 'aurora-night' ||
      stadiumTheme === 'midnight-violet' ||
      stadiumTheme === 'winter-frost';
    renderer.toneMappingExposure = isNightLike ? 1.08 : 1.0;
    renderer.setPixelRatio(getRecommendedPixelRatio(isSoftwareGl, 2, 1.25));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = container.clientWidth || 800;
    const initH = container.clientHeight || 480;
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const fogHex =
      stadiumTheme === 'aurora-night'
        ? 0x042f2e
        : stadiumTheme === 'midnight-violet'
        ? 0x140728
        : stadiumTheme === 'winter-frost'
        ? 0x071e33
        : stadiumTheme === 'night-floodlights'
        ? 0x0b1526
        : stadiumTheme === 'golden-hour'
        ? 0x7c2d12
        : 0xbae6fd;
    scene.fog = new THREE.Fog(fogHex, 46, 145);

    const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.25, 220);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      stadiumTheme === 'aurora-night'
        ? 0x5eead4
        : stadiumTheme === 'midnight-violet'
        ? 0xc084fc
        : stadiumTheme === 'winter-frost'
        ? 0x7dd3fc
        : stadiumTheme === 'night-floodlights'
        ? 0x93c5fd
        : stadiumTheme === 'golden-hour'
        ? 0xfdba74
        : 0xe0f2fe,
      0x14331f,
      isNightLike ? 0.85 : 0.9
    );
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(
      stadiumTheme === 'aurora-night'
        ? 0xccfbf1
        : stadiumTheme === 'midnight-violet'
        ? 0xf3e8ff
        : stadiumTheme === 'winter-frost'
        ? 0xe0f2fe
        : stadiumTheme === 'golden-hour'
        ? 0xffedd5
        : 0xffffff,
      isNightLike ? 1.98 : 2.15
    );
    sunLight.position.set(
      stadiumTheme === 'golden-hour' ? 28 : 18,
      stadiumTheme === 'golden-hour' ? 19 : 34,
      stadiumTheme === 'golden-hour' ? 16 : 24
    );
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 4;
      sunLight.shadow.camera.far = 95;
      sunLight.shadow.camera.left = -22;
      sunLight.shadow.camera.right = 22;
      sunLight.shadow.camera.top = 24;
      sunLight.shadow.camera.bottom = -16;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    // World & Rigs
    const shadowTex = createContactShadowTexture();
    const world = buildStrikerStadiumWorld(stadiumTheme, maxAniso);
    scene.add(world.root);

    const ballRig = buildFootballRig(ballSpec, shadowTex, maxAniso);
    scene.add(ballRig.root);
    scene.add(ballRig.shadow);

    const gkRig = buildGoalkeeperRig(shadowTex);
    gkRig.root.position.set(0, 0, 0.45);
    scene.add(gkRig.root);

    // Free-Kick Defender Wall Pool (up to 4 defenders)
    const wallRigs: WallDefenderRig[] = [];
    for (let i = 0; i < 4; i++) {
      const wr = buildWallDefenderRig();
      wr.root.visible = false;
      scene.add(wr.root);
      wallRigs.push(wr);
    }

    // Dotted 3D Curved Aim Preview Ribbon (20 spheres)
    const AIM_DOTS = 20;
    const aimDotsGroup = new THREE.Group();
    const aimDotMeshes: THREE.Mesh[] = [];
    const aimDotGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const aimDotMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    for (let i = 0; i < AIM_DOTS; i++) {
      const m = new THREE.Mesh(aimDotGeo, aimDotMat);
      const scale = 1.0 - (i / AIM_DOTS) * 0.55;
      m.scale.setScalar(scale);
      m.visible = false;
      aimDotsGroup.add(m);
      aimDotMeshes.push(m);
    }
    scene.add(aimDotsGroup);

    // Impact Flash / Spark Ring for Top Bins or Post Clangs
    const impactRingGeo = new THREE.RingGeometry(0.18, 0.36, 24);
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
    impactRing.visible = false;
    scene.add(impactRing);

    // Ball trail points (subtle flight ribbon)
    const TRAIL_MAX = 24;
    const trailDots: THREE.Mesh[] = [];
    const trailGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    for (let i = 0; i < TRAIL_MAX; i++) {
      const m = new THREE.Mesh(trailGeo, trailMat);
      m.visible = false;
      scene.add(m);
      trailDots.push(m);
    }

    // Match Simulation State
    const sim = {
      phase: 'aiming' as StrikerPhase,
      turnRole: 'player-shoot' as StrikerTurnRole,
      round: 1,
      maxRounds: 5,
      isSuddenDeath: false,
      p1Score: 0,
      aiScore: 0,
      p1History: ['pending', 'pending', 'pending', 'pending', 'pending'] as (
        | 'goal'
        | 'miss'
        | 'pending'
      )[],
      aiHistory: ['pending', 'pending', 'pending', 'pending', 'pending'] as (
        | 'goal'
        | 'miss'
        | 'pending'
      )[],
      freeKickScore: 0,
      freeKickLives: 3,
      freeKickStreak: 0,
      bestStreak: 0,
      freeKickLevel: 1,
      blitzTimeLeftSec: 60,
      blitzGoals: 0,
      blitzCombo: 0,

      // Totals for match summary
      goalsScored: 0,
      shotsTaken: 0,
      savesMade: 0,
      topBinsCount: 0,
      bestShotSpeedKmh: 0,

      // Kick setup
      spotX: 0,
      spotZ: 11.0,
      windX: 0,
      windZ: 0,
      windMps: 0,
      windDirLabel: 'Calm',
      wallCount: 0,
      wallX: 0,
      wallZ: 99,
      wallJumpActive: false,
      wallJumpT: 0,
      targetSide: null as 'left' | 'right' | null,

      // Ball physics
      bx: 0,
      by: BALL_RADIUS,
      bz: 11.0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      crossedGoalLine: false,
      hitPostThisShot: false,
      hitKeeperThisShot: false,
      hitWallThisShot: false,
      hitTargetThisShot: false,
      shotResolved: false,
      flightElapsed: 0,
      shotResultTimer: 0,
      slowMoScale: 1,

      // Goalkeeper state
      gkDiveZone: 'center' as DiveZone,
      gkSelectedDive: null as DiveZone | null,
      gkPassSecretZone: null as DiveZone | null,
      passAndPlaySecretReady: false,
      gkDiving: false,
      gkDiveDelay: 0.25,
      gkDiveElapsed: 0,
      keeperWindowRemainingSec: 0,
      aiShotPlanned: null as ComputedShotPlan | null,

      // Replay & trail
      lastTelemetry: null as KickTelemetry | null,
      isReplaying: false,
      replayPrevPhase: 'aiming' as StrikerPhase,
      trailCursor: 0,
      trailAccum: 0,
      impactTimer: 0,
      crowdCheerTimer: 0,

      // UI feedback
      lastOutcome: null as KickOutcome | null,
      lastBannerText: 'Flick toward goal & bend to curve!',
      lastSubText: 'Swipe up quickly for power; arc left/right to bend around the keeper',
      lastShotSpeedKmh: 0,
      lastCurvePts: 0,
      aimPreview: {
        isAiming: false,
        powerPct: 0,
        curvePct: 0,
        liftPct: 0,
      },
      matchSummary: null as StrikerMatchSummary | null,

      // Timers
      elapsed: 0,
      hudAccum: 0,
      lastCommandNonce: -1,
    };

    const clearTrail = () => {
      for (const m of trailDots) m.visible = false;
      sim.trailCursor = 0;
    };

    const clearAimDots = () => {
      for (const m of aimDotMeshes) m.visible = false;
    };

    const configureTurnSpot = () => {
      clearTrail();
      clearAimDots();
      sim.crossedGoalLine = false;
      sim.hitPostThisShot = false;
      sim.hitKeeperThisShot = false;
      sim.hitWallThisShot = false;
      sim.hitTargetThisShot = false;
      sim.shotResolved = false;
      sim.flightElapsed = 0;
      sim.slowMoScale = 1;
      sim.gkDiving = false;
      sim.gkDiveElapsed = 0;
      sim.wallJumpActive = false;
      sim.wallJumpT = 0;
      sim.gkSelectedDive = null;
      sim.gkPassSecretZone = null;
      sim.passAndPlaySecretReady = false;

      if (mode === 'freekick') {
        const lvl = sim.freeKickLevel;
        const dist = Math.min(26.5, 16.5 + (lvl - 1) * 1.45);
        const angleRange = Math.min(6.8, 2.2 + (lvl - 1) * 0.7);
        const sideSign = lvl % 2 === 1 ? -1 : 1;
        sim.spotX = sideSign * (1.2 + Math.random() * angleRange);
        sim.spotZ = dist;

        // Place Free-Kick Wall 9.15m ahead along the line to goal center
        const toGoalX = -sim.spotX;
        const toGoalZ = -sim.spotZ;
        const len = Math.hypot(toGoalX, toGoalZ) || 1;
        const ux = toGoalX / len;
        const uz = toGoalZ / len;
        sim.wallX = sim.spotX + ux * 9.15;
        sim.wallZ = sim.spotZ + uz * 9.15;
        sim.wallCount = Math.min(4, 2 + Math.floor((lvl - 1) / 2));

        // Gentle wind on levels 2+
        if (lvl >= 2) {
          const w = (Math.random() - 0.5) * Math.min(4.2, 1.4 + lvl * 0.45);
          sim.windX = w;
          sim.windZ = (Math.random() - 0.5) * 1.2;
          sim.windMps = Math.round(Math.abs(w) * 10) / 10;
          sim.windDirLabel = w > 0.35 ? 'Wind →' : w < -0.35 ? '← Wind' : 'Calm';
        } else {
          sim.windX = 0;
          sim.windZ = 0;
          sim.windMps = 0;
          sim.windDirLabel = 'Calm';
        }

        // Enable top-bin targets
        world.goalRig.leftTarget.visible = true;
        world.goalRig.rightTarget.visible = true;
        sim.targetSide = lvl % 2 === 1 ? 'right' : 'left';
        world.goalRig.leftTargetMat.emissiveIntensity = sim.targetSide === 'left' ? 1.2 : 0.4;
        world.goalRig.rightTargetMat.emissiveIntensity = sim.targetSide === 'right' ? 1.2 : 0.4;
      } else {
        // Penalty Duel / Blitz / Pass & Play spot at 11.0m
        sim.spotX = 0;
        sim.spotZ = 11.0;
        sim.wallCount = 0;
        sim.windX = 0;
        sim.windZ = 0;
        sim.windMps = 0;
        sim.windDirLabel = 'Calm';
        world.goalRig.leftTarget.visible = false;
        world.goalRig.rightTarget.visible = false;
        sim.targetSide = null;
      }

      // Position Free-Kick Wall Defenders perpendicular to kick-to-goal vector
      const toGoalX = -sim.spotX;
      const toGoalZ = -sim.spotZ;
      const yaw = Math.atan2(toGoalX, toGoalZ);
      const perpX = Math.cos(yaw);
      const perpZ = -Math.sin(yaw);
      for (let i = 0; i < wallRigs.length; i++) {
        const wr = wallRigs[i];
        if (i < sim.wallCount) {
          wr.root.visible = true;
          const offset = (i - (sim.wallCount - 1) / 2) * 0.56;
          wr.root.position.set(sim.wallX + perpX * offset, 0, sim.wallZ + perpZ * offset);
          wr.root.rotation.y = yaw;
          wr.bodyPivot.position.y = 0;
        } else {
          wr.root.visible = false;
        }
      }

      sim.bx = sim.spotX;
      sim.by = BALL_RADIUS;
      sim.bz = sim.spotZ;
      sim.vx = 0;
      sim.vy = 0;
      sim.vz = 0;
      sim.spinX = 0;
      sim.spinY = 0;
      sim.spinZ = 0;

      ballRig.root.position.set(sim.bx, sim.by, sim.bz);
      ballRig.root.rotation.set(0, 0, 0);
      ballRig.shadow.position.set(sim.bx, 0.015, sim.bz);
      ballRig.shadow.scale.setScalar(1);

      gkRig.hipPivot.position.set(0, 0.9, 0);
      gkRig.hipPivot.rotation.set(0, 0, 0);

      // Prepare Keeper turn or Striker turn
      if (sim.turnRole === 'player-keep') {
        sim.phase = 'keeper-ready';
        sim.keeperWindowRemainingSec = 1.65;
        sim.lastBannerText = 'YOUR TURN IN GOAL — CHOOSE YOUR DIVE!';
        sim.lastSubText = 'Tap a goal corner or swipe left/right before the striker kicks';
        // Pre-plan AI penalty kick
        const zones: DiveZone[] = [
          'top-left',
          'bottom-left',
          'center',
          'top-right',
          'bottom-right',
        ];
        const targetZone = zones[Math.floor(Math.random() * zones.length)];
        const coords = getZoneCoordinates(targetZone);
        const jitterX = (1 - diffSpec.aiShotAccuracy) * (Math.random() - 0.5) * 2.1;
        const jitterY = (1 - diffSpec.aiShotAccuracy) * (Math.random() - 0.5) * 0.7;
        const spd = 23 + diffSpec.aiShotPower * 8.5;
        const flightTime = 11.0 / spd;
        const curveSign = targetZone.includes('left') ? -1 : targetZone.includes('right') ? 1 : 0;
        const spinY = curveSign * (4.5 + Math.random() * 5.0);
        // Compensate initial horizontal aim slightly for Magnus curve
        const aimX = coords.x + jitterX + curveSign * 0.85;
        const targetY = Math.max(0.35, coords.y + jitterY);
        const vy = targetY / flightTime + 0.5 * GRAVITY * flightTime;
        const dx = aimX - sim.spotX;
        const dz = -sim.spotZ;
        const norm = Math.hypot(dx, dz) || 1;
        sim.aiShotPlanned = {
          vx: (dx / norm) * spd,
          vy,
          vz: (dz / norm) * spd,
          spinX: -1.8,
          spinY,
          spinZ: 0,
          speedKmh: Math.round(spd * 3.6),
          powerPct: 80,
          curvePct: 40,
          liftPct: 45,
        };
      } else {
        sim.phase = 'aiming';
        if (mode === 'pass-and-play') {
          const strikerLabel = sim.turnRole === 'player-shoot' ? 'Player 1' : 'Player 2';
          const keeperLabel = sim.turnRole === 'player-shoot' ? 'Player 2' : 'Player 1';
          sim.lastBannerText = `${strikerLabel} Kicking · ${keeperLabel} Keeping`;
          sim.lastSubText = 'Keeper can tap a secret corner first, then Striker flicks!';
        } else if (mode === 'freekick') {
          sim.lastBannerText = `Free Kick · ${Math.round(sim.spotZ)}m Out`;
          sim.lastSubText = 'Draw a curved swipe around the defender wall into the top bins!';
        } else if (mode === 'blitz') {
          sim.lastBannerText = '60s Rapid Shootout — Fire!';
          sim.lastSubText = 'Chain goals for combo multipliers!';
        } else {
          sim.lastBannerText = 'Your Kick — Flick & Curve!';
          sim.lastSubText = 'Swipe toward goal and bend left or right to curl past the keeper';
        }
      }
      strikerAudio.playWhistle(soundRef.current);
    };

    configureTurnSpot();

    // Snap camera immediately on init
    camera.position.set(sim.spotX * 0.9, 2.35, sim.spotZ + 5.8);
    camera.lookAt(0, 1.15, 0);

    /**
     * Converts a 2D pointer polyline into real 3D launch velocity & Magnus spin.
     */
    const computeShotFromStroke = (pts: PointerSample[]): ComputedShotPlan | null => {
      if (pts.length < 2) return null;
      const p0 = pts[0];
      const pEnd = pts[pts.length - 1];
      const dxTotal = pEnd.x - p0.x;
      const dyTotal = p0.y - pEnd.y; // positive = dragged UP toward goal
      const chordLen = Math.hypot(dxTotal, dyTotal);
      if (chordLen < 28 || dyTotal < 18) return null;

      const w = renderer.domElement.clientWidth || 640;
      const h = renderer.domElement.clientHeight || 420;
      const normScale = Math.min(w, h);

      // Duration factor rewards crisp fast flicks cleanly while keeping smooth slow drags controllable
      const durationSec = Math.max(0.08, Math.min(1.2, (pEnd.t - p0.t) / 1000));
      const length01 = THREE.MathUtils.clamp(chordLen / (normScale * 0.52), 0.15, 1.0);
      const speedBonus01 = THREE.MathUtils.clamp(
        (chordLen / durationSec) / (normScale * 1.9),
        0,
        1
      );
      const power01 = THREE.MathUtils.clamp(length01 * 0.65 + speedBonus01 * 0.35, 0.18, 1.0);

      // Speed in m/s (strong enough for 25m free kicks and crisp 11m penalties)
      const baseSpeed = mode === 'freekick' ? 21.5 + power01 * 14.5 : 19.5 + power01 * 14.0;

      // Measure initial launch direction vs final swipe direction to extract intentional curve!
      const midIdx = Math.max(1, Math.floor(pts.length * 0.45));
      const pMid = pts[midIdx];
      const dx1 = pMid.x - p0.x;
      const dy1 = p0.y - pMid.y;

      // Maximum lateral bow away from chord (captures C-arc swipes!)
      let peakBow = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const t = i / (pts.length - 1);
        const chordAtX = p0.x + dxTotal * t;
        const dev = pts[i].x - chordAtX;
        if (Math.abs(dev) > Math.abs(peakBow)) {
          peakBow = dev;
        }
      }

      // If user bowed OUT right (+peakBow) and finished inward left -> curve LEFT (positive spinY)
      // Also support straight-then-whip where pEnd.x deviates from initial ray
      const whipX = pEnd.x - (p0.x + dx1 * (dyTotal / Math.max(12, dy1)));
      const curvePixels = peakBow * 1.45 - whipX * 0.75;
      const curveNorm = THREE.MathUtils.clamp(curvePixels / (normScale * 0.16), -1.0, 1.0);

      // Horizontal aim uses start->mid weighted with chord so curved strokes start OUTSIDE and bend IN!
      const aimXNorm = THREE.MathUtils.clamp(
        ((dx1 / Math.max(24, dy1)) * 0.48 + (dxTotal / Math.max(24, dyTotal)) * 0.52) * 0.95,
        -0.72,
        0.72
      );

      // Compute vector toward goal center from current kick spot
      const toGoalX = -sim.spotX;
      const toGoalZ = -sim.spotZ;
      const distToGoal = Math.hypot(toGoalX, toGoalZ);
      const baseYaw = Math.atan2(toGoalX, toGoalZ); // ~PI (pointing -Z)
      const aimYaw = baseYaw - aimXNorm * 0.42;

      // Elevation angle scaled by distance + power so top-corner curlers dip smoothly under bar
      const distFactor = THREE.MathUtils.clamp((distToGoal - 11) / 14, 0, 1);
      const elevAngle =
        THREE.MathUtils.lerp(0.11, 0.34, power01) + distFactor * 0.085;

      const horizSpeed = baseSpeed * Math.cos(elevAngle);
      const vx = Math.sin(aimYaw) * horizSpeed;
      const vz = Math.cos(aimYaw) * horizSpeed;
      const vy = baseSpeed * Math.sin(elevAngle);

      // Magnus Spin (rad/s): spinY bends sideways, subtle spinX topspin creates satisfying dip!
      const spinY = curveNorm * 14.5;
      const spinX = -power01 * (2.6 + Math.abs(curveNorm) * 2.4);

      return {
        vx,
        vy,
        vz,
        spinX,
        spinY,
        spinZ: 0,
        speedKmh: Math.round(baseSpeed * 3.6),
        powerPct: Math.round(power01 * 100),
        curvePct: Math.round(curveNorm * 100),
        liftPct: Math.round(((elevAngle - 0.1) / 0.34) * 100),
      };
    };

    const updateAimPreviewDots = (plan: ComputedShotPlan | null) => {
      if (!plan) {
        clearAimDots();
        sim.aimPreview.isAiming = false;
        return;
      }
      sim.aimPreview = {
        isAiming: true,
        powerPct: plan.powerPct,
        curvePct: plan.curvePct,
        liftPct: plan.liftPct,
      };

      // Integrate forward deterministically for dotted 3D curve preview
      let px = sim.spotX;
      let py = BALL_RADIUS;
      let pz = sim.spotZ;
      let vx = plan.vx;
      let vy = plan.vy;
      let vz = plan.vz;
      const spinVec = _scratchV1.set(plan.spinX, plan.spinY, plan.spinZ);
      const velVec = _scratchV2;

      const dtStep = 0.024;
      const maxDots = difficulty === 'world-class' ? 12 : difficulty === 'pro' ? 15 : AIM_DOTS;

      for (let step = 0; step < AIM_DOTS; step++) {
        const dot = aimDotMeshes[step];
        if (step >= maxDots || pz < -0.2 || py < 0.05) {
          dot.visible = false;
          continue;
        }
        // Advance 1 step
        velVec.set(vx, vy, vz);
        const speed = velVec.length();
        _scratchCross.crossVectors(spinVec, velVec);
        const ax = -DRAG_COEFF * speed * vx + MAGNUS_COEFF * _scratchCross.x + sim.windX * 0.45;
        const ay = -GRAVITY - DRAG_COEFF * speed * vy + MAGNUS_COEFF * _scratchCross.y;
        const az = -DRAG_COEFF * speed * vz + MAGNUS_COEFF * _scratchCross.z + sim.windZ * 0.45;

        vx += ax * dtStep;
        vy += ay * dtStep;
        vz += az * dtStep;
        px += vx * dtStep;
        py += vy * dtStep;
        pz += vz * dtStep;

        dot.position.set(px, Math.max(0.08, py), pz);
        dot.visible = true;
      }
    };

    const launchShot = (plan: ComputedShotPlan, isPlayerShot: boolean, gkZoneOverride?: DiveZone) => {
      clearAimDots();
      clearTrail();
      sim.aimPreview.isAiming = false;
      sim.bx = sim.spotX;
      sim.by = BALL_RADIUS;
      sim.bz = sim.spotZ;
      sim.vx = plan.vx;
      sim.vy = plan.vy;
      sim.vz = plan.vz;
      sim.spinX = plan.spinX;
      sim.spinY = plan.spinY;
      sim.spinZ = plan.spinZ;
      sim.lastShotSpeedKmh = plan.speedKmh;
      sim.lastCurvePts = Math.abs(plan.curvePct);
      sim.crossedGoalLine = false;
      sim.hitPostThisShot = false;
      sim.hitKeeperThisShot = false;
      sim.hitWallThisShot = false;
      sim.hitTargetThisShot = false;
      sim.shotResolved = false;
      sim.flightElapsed = 0;
      sim.slowMoScale = 1;
      sim.phase = 'ball-in-flight';

      if (sim.wallCount > 0) {
        sim.wallJumpActive = true;
        sim.wallJumpT = 0;
      }

      // Determine Goalkeeper Dive Response
      if (gkZoneOverride) {
        sim.gkDiveZone = gkZoneOverride;
        sim.gkDiveDelay = 0.05;
        sim.gkDiving = true;
        sim.gkDiveElapsed = 0;
      } else if (sim.turnRole === 'player-keep') {
        sim.gkDiveZone = sim.gkSelectedDive ?? 'center';
        sim.gkDiveDelay = 0.04;
        sim.gkDiving = true;
        sim.gkDiveElapsed = 0;
      } else if (mode === 'pass-and-play' && sim.gkPassSecretZone) {
        sim.gkDiveZone = sim.gkPassSecretZone;
        sim.gkDiveDelay = 0.08;
        sim.gkDiving = true;
        sim.gkDiveElapsed = 0;
      } else {
        // AI Goalkeeper reads the trajectory with calibrated delay + prediction error
        const flightTimeEst = Math.max(0.32, sim.spotZ / Math.max(10, Math.abs(plan.vz)));
        const tPred = Math.min(0.9, flightTimeEst * 0.85);
        // Rough Magnus prediction including some uncertainty
        const curveDriftEst = -plan.spinY * 0.045 * tPred * tPred * 5.2;
        const predX = sim.spotX + plan.vx * tPred + curveDriftEst * diffSpec.keeperReadSkill;
        const predY = BALL_RADIUS + plan.vy * tPred - 0.5 * GRAVITY * tPred * tPred;
        const noise = (1 - diffSpec.keeperReadSkill) * (Math.random() - 0.5) * 4.2;
        const readX = predX + noise;

        if (Math.abs(readX) < 0.72) {
          sim.gkDiveZone = 'center';
        } else if (readX < 0) {
          sim.gkDiveZone = predY > 1.25 ? 'top-left' : 'bottom-left';
        } else {
          sim.gkDiveZone = predY > 1.25 ? 'top-right' : 'bottom-right';
        }
        sim.gkDiveDelay = THREE.MathUtils.lerp(0.34, 0.13, diffSpec.keeperReadSkill);
        sim.gkDiving = false;
        sim.gkDiveElapsed = 0;
      }

      // Save telemetry for Instant Replay
      sim.lastTelemetry = {
        spotX: sim.spotX,
        spotZ: sim.spotZ,
        vx: plan.vx,
        vy: plan.vy,
        vz: plan.vz,
        spinX: plan.spinX,
        spinY: plan.spinY,
        spinZ: plan.spinZ,
        windX: sim.windX,
        windZ: sim.windZ,
        gkDiveZone: sim.gkDiveZone,
        gkDiveDelay: sim.gkDiveDelay,
        wallCount: sim.wallCount,
        wallX: sim.wallX,
        wallZ: sim.wallZ,
        targetSide: sim.targetSide,
        outcome: 'missed',
        speedKmh: plan.speedKmh,
        curveIndex: Math.abs(plan.curvePct),
        isPlayerShot,
      };

      strikerAudio.playKick(soundRef.current, plan.powerPct / 100);
      if (Math.abs(plan.curvePct) >= 28) {
        strikerAudio.playSwerveWhoosh(soundRef.current, Math.abs(plan.curvePct) / 100);
      }
    };

    // Pointer Gesture Capture (Flick-to-Curve + Keeper Swipe)
    let activePointerId: number | null = null;
    const strokePts: PointerSample[] = [];
    let keeperSwipeStart: PointerSample | null = null;

    const handlePointerDown = (e: PointerEvent) => {
      if (activePointerId !== null) return;
      if (sim.isReplaying) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (sim.phase === 'aiming') {
        activePointerId = e.pointerId;
        renderer.domElement.setPointerCapture(e.pointerId);
        strokePts.length = 0;
        strokePts.push({ x: px, y: py, t: performance.now() });
      } else if (sim.phase === 'keeper-ready') {
        activePointerId = e.pointerId;
        renderer.domElement.setPointerCapture(e.pointerId);
        keeperSwipeStart = { x: px, y: py, t: performance.now() };
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (sim.phase === 'aiming') {
        const last = strokePts[strokePts.length - 1];
        if (!last || Math.hypot(px - last.x, py - last.y) >= 4) {
          strokePts.push({ x: px, y: py, t: performance.now() });
        }
        const plan = computeShotFromStroke(strokePts);
        updateAimPreviewDots(plan);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      activePointerId = null;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }

      const rect = renderer.domElement.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (sim.phase === 'aiming') {
        strokePts.push({ x: px, y: py, t: performance.now() });
        const plan = computeShotFromStroke(strokePts);
        strokePts.length = 0;
        if (plan) {
          launchShot(plan, sim.turnRole !== 'p2-shoot');
        } else {
          updateAimPreviewDots(null);
        }
      } else if (sim.phase === 'keeper-ready' && keeperSwipeStart) {
        const dx = px - keeperSwipeStart.x;
        const dy = py - keeperSwipeStart.y;
        keeperSwipeStart = null;
        let zone: DiveZone = 'center';
        if (Math.hypot(dx, dy) > 22) {
          if (dx < -16) {
            zone = dy < -14 ? 'top-left' : 'bottom-left';
          } else if (dx > 16) {
            zone = dy < -14 ? 'top-right' : 'bottom-right';
          } else {
            zone = 'center';
          }
        } else {
          // Click directly on left/right/top/bottom of viewport
          const nx = (px / Math.max(1, rect.width)) * 2 - 1;
          const ny = py / Math.max(1, rect.height);
          if (Math.abs(nx) < 0.22) zone = 'center';
          else if (nx < 0) zone = ny < 0.45 ? 'top-left' : 'bottom-left';
          else zone = ny < 0.45 ? 'top-right' : 'bottom-right';
        }
        sim.gkSelectedDive = zone;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);

    // Resolve completed shot into scoreboard & next turn logic
    const finalizeOutcome = (outcome: KickOutcome) => {
      if (sim.shotResolved) return;
      sim.shotResolved = true;
      sim.slowMoScale = 1;
      if (sim.lastTelemetry) {
        sim.lastTelemetry.outcome = outcome;
      }
      sim.lastOutcome = outcome;

      if (sim.isReplaying) {
        sim.phase = 'shot-result';
        sim.shotResultTimer = 1.15;
        return;
      }

      const isGoal = outcome === 'goal' || outcome === 'top-bins';

      if (mode === 'freekick') {
        sim.shotsTaken += 1;
        if (isGoal) {
          sim.goalsScored += 1;
          sim.freeKickStreak += 1;
          sim.bestStreak = Math.max(sim.bestStreak, sim.freeKickStreak);
          const basePts = outcome === 'top-bins' ? 250 : 120;
          const targetBonus = sim.hitTargetThisShot ? 180 : 0;
          const curveBonus = Math.round(sim.lastCurvePts * 1.4);
          const streakMult = Math.min(3.0, 1 + (sim.freeKickStreak - 1) * 0.25);
          const totalPts = Math.round((basePts + targetBonus + curveBonus) * streakMult);
          sim.freeKickScore += totalPts;
          if (outcome === 'top-bins') sim.topBinsCount += 1;
          if (sim.lastShotSpeedKmh > sim.bestShotSpeedKmh) {
            sim.bestShotSpeedKmh = sim.lastShotSpeedKmh;
          }
          sim.freeKickLevel += 1;
          sim.lastBannerText = sim.hitTargetThisShot
            ? `BULLSEYE TOP BINS! +${totalPts} PTS`
            : outcome === 'top-bins'
            ? `TOP BINS SCREAMER! +${totalPts} PTS`
            : `GOAL! +${totalPts} PTS`;
          sim.lastSubText = `${sim.lastShotSpeedKmh} km/h · Curve ${sim.lastCurvePts}% · Streak ${sim.freeKickStreak}x`;
          sim.crowdCheerTimer = 2.0;
          strikerAudio.playNetGoal(soundRef.current, outcome === 'top-bins');
        } else {
          sim.freeKickLives -= 1;
          sim.freeKickStreak = 0;
          sim.lastBannerText =
            outcome === 'saved'
              ? 'SAVED BY THE KEEPER!'
              : outcome === 'post-out'
              ? 'OFF THE WOODWORK!'
              : sim.hitWallThisShot
              ? 'BLOCKED BY THE WALL!'
              : 'WIDE OF THE MARK!';
          sim.lastSubText =
            sim.freeKickLives > 0
              ? `${sim.freeKickLives} ${sim.freeKickLives === 1 ? 'life' : 'lives'} remaining`
              : 'Final ball used!';
        }
        sim.phase = 'shot-result';
        sim.shotResultTimer = 1.65;
      } else if (mode === 'blitz') {
        sim.shotsTaken += 1;
        if (isGoal) {
          sim.goalsScored += 1;
          sim.blitzGoals += 1;
          sim.blitzCombo += 1;
          sim.bestStreak = Math.max(sim.bestStreak, sim.blitzCombo);
          if (outcome === 'top-bins') sim.topBinsCount += 1;
          if (sim.lastShotSpeedKmh > sim.bestShotSpeedKmh) {
            sim.bestShotSpeedKmh = sim.lastShotSpeedKmh;
          }
          sim.lastBannerText =
            outcome === 'top-bins'
              ? `TOP BINS! (${sim.blitzCombo}x COMBO)`
              : `GOAL! (${sim.blitzCombo}x COMBO)`;
          sim.lastSubText = `${sim.lastShotSpeedKmh} km/h`;
          sim.crowdCheerTimer = 1.4;
          strikerAudio.playNetGoal(soundRef.current, outcome === 'top-bins');
        } else {
          sim.blitzCombo = 0;
          sim.lastBannerText =
            outcome === 'saved' ? 'KEEPER PARRIED!' : outcome === 'post-out' ? 'POST!' : 'MISSED!';
          sim.lastSubText = 'Quick reload — next ball ready!';
        }
        sim.phase = 'shot-result';
        sim.shotResultTimer = 0.85;
      } else {
        // Penalty Duel or Pass & Play
        const kickingIsP1 = sim.turnRole === 'player-shoot';
        const idx = sim.round - 1;
        if (kickingIsP1) {
          sim.shotsTaken += 1;
          while (sim.p1History.length <= idx) sim.p1History.push('pending');
          sim.p1History[idx] = isGoal ? 'goal' : 'miss';
          if (isGoal) {
            sim.p1Score += 1;
            sim.goalsScored += 1;
            sim.freeKickStreak += 1;
            sim.bestStreak = Math.max(sim.bestStreak, sim.freeKickStreak);
            if (outcome === 'top-bins') sim.topBinsCount += 1;
            if (sim.lastShotSpeedKmh > sim.bestShotSpeedKmh) {
              sim.bestShotSpeedKmh = sim.lastShotSpeedKmh;
            }
            sim.lastBannerText = outcome === 'top-bins' ? 'UNSTOPPABLE TOP BINS!' : 'GOAL!';
            sim.lastSubText = `${sim.lastShotSpeedKmh} km/h · Curve ${sim.lastCurvePts}%`;
            sim.crowdCheerTimer = 1.9;
            strikerAudio.playNetGoal(soundRef.current, outcome === 'top-bins');
          } else {
            sim.freeKickStreak = 0;
            sim.lastBannerText =
              outcome === 'saved'
                ? 'SAVED!'
                : outcome === 'post-out'
                ? 'CLANG! OFF THE POST!'
                : 'OFF TARGET!';
            sim.lastSubText = 'Opponent steps up to the spot...';
          }
        } else {
          // Player 1 Keeping (or Player 2 Kicking in Pass & Play)
          while (sim.aiHistory.length <= idx) sim.aiHistory.push('pending');
          sim.aiHistory[idx] = isGoal ? 'goal' : 'miss';
          if (isGoal) {
            sim.aiScore += 1;
            sim.lastBannerText =
              mode === 'pass-and-play' ? 'PLAYER 2 SCORES!' : 'STRIKER CONVERTS!';
            sim.lastSubText = 'Back to the spot for the next kick';
            strikerAudio.playNetGoal(soundRef.current, outcome === 'top-bins');
          } else {
            if (outcome === 'saved') {
              sim.savesMade += 1;
              sim.lastBannerText = 'WHAT A SAVE!';
              sim.lastSubText = 'Outstretched fingertips deny the striker!';
              sim.crowdCheerTimer = 1.8;
            } else {
              sim.lastBannerText =
                outcome === 'post-out' ? 'SAVED BY THE WOODWORK!' : 'BLAZED OVER!';
              sim.lastSubText = 'Big miss!';
            }
          }
        }
        sim.phase = 'shot-result';
        sim.shotResultTimer = 1.75;
      }
    };

    const advanceTurnOrFinish = () => {
      if (sim.isReplaying) {
        sim.isReplaying = false;
        sim.phase = sim.replayPrevPhase;
        if (sim.phase === 'aiming' || sim.phase === 'keeper-ready') {
          configureTurnSpot();
        }
        return;
      }

      if (mode === 'freekick') {
        if (sim.freeKickLives <= 0) {
          const xp = 25 + sim.goalsScored * 8 + Math.round(sim.freeKickScore / 50);
          sim.matchSummary = {
            winner: 'complete',
            headline: 'Free-Kick Challenge Complete',
            finalScoreText: `${sim.freeKickScore.toLocaleString()} pts`,
            goalsScored: sim.goalsScored,
            shotsTaken: sim.shotsTaken,
            savesMade: 0,
            topBinsCount: sim.topBinsCount,
            bestShotSpeedKmh: sim.bestShotSpeedKmh,
            freeKickPoints: sim.freeKickScore,
            bestStreak: sim.bestStreak,
            xpEarned: xp,
          };
          sim.phase = 'finished';
          onFinishRef.current(sim.matchSummary);
          return;
        }
        configureTurnSpot();
        return;
      }

      if (mode === 'blitz') {
        if (sim.blitzTimeLeftSec <= 0) {
          const xp = 20 + sim.blitzGoals * 10;
          sim.matchSummary = {
            winner: 'complete',
            headline: '60s Blitz Complete!',
            finalScoreText: `${sim.blitzGoals} Goals`,
            goalsScored: sim.goalsScored,
            shotsTaken: sim.shotsTaken,
            savesMade: 0,
            topBinsCount: sim.topBinsCount,
            bestShotSpeedKmh: sim.bestShotSpeedKmh,
            freeKickPoints: 0,
            bestStreak: sim.bestStreak,
            xpEarned: xp,
          };
          sim.phase = 'finished';
          strikerAudio.playVictoryFanfare(soundRef.current);
          onFinishRef.current(sim.matchSummary);
          return;
        }
        configureTurnSpot();
        return;
      }

      // Penalty Duel / Pass & Play
      const p1Taken = sim.p1History.filter((x) => x !== 'pending').length;
      const aiTaken = sim.aiHistory.filter((x) => x !== 'pending').length;

      // Early clinch check during standard 5 rounds
      if (!sim.isSuddenDeath) {
        const p1Rem = 5 - p1Taken;
        const aiRem = 5 - aiTaken;
        const earlyWinP1 = sim.p1Score - sim.aiScore > aiRem;
        const earlyWinAi = sim.aiScore - sim.p1Score > p1Rem;
        const round5Done = p1Taken >= 5 && aiTaken >= 5 && sim.p1Score !== sim.aiScore;

        if (earlyWinP1 || earlyWinAi || round5Done) {
          const p1Won = sim.p1Score > sim.aiScore;
          const xp = p1Won ? 55 + sim.goalsScored * 6 : 20 + sim.goalsScored * 5;
          sim.matchSummary = {
            winner: p1Won ? 'p1' : mode === 'pass-and-play' ? 'p2' : 'ai',
            headline: p1Won
              ? 'Shootout Champions!'
              : mode === 'pass-and-play'
              ? 'Player 2 Wins the Shootout!'
              : 'Keeper Prevails!',
            finalScoreText: `${sim.p1Score} – ${sim.aiScore}`,
            goalsScored: sim.goalsScored,
            shotsTaken: sim.shotsTaken,
            savesMade: sim.savesMade,
            topBinsCount: sim.topBinsCount,
            bestShotSpeedKmh: sim.bestShotSpeedKmh,
            freeKickPoints: 0,
            bestStreak: sim.bestStreak,
            xpEarned: xp,
          };
          sim.phase = 'finished';
          if (p1Won) strikerAudio.playVictoryFanfare(soundRef.current);
          onFinishRef.current(sim.matchSummary);
          return;
        }

        if (p1Taken >= 5 && aiTaken >= 5 && sim.p1Score === sim.aiScore) {
          sim.isSuddenDeath = true;
        }
      } else {
        // Sudden death ends once both sides have taken equal kicks and score differs
        if (p1Taken === aiTaken && sim.p1Score !== sim.aiScore) {
          const p1Won = sim.p1Score > sim.aiScore;
          const xp = p1Won ? 75 + sim.goalsScored * 6 : 28 + sim.goalsScored * 5;
          sim.matchSummary = {
            winner: p1Won ? 'p1' : mode === 'pass-and-play' ? 'p2' : 'ai',
            headline: p1Won ? 'Sudden Death Victory!' : 'Sudden Death Heartbreak',
            finalScoreText: `${sim.p1Score} – ${sim.aiScore} (SD)`,
            goalsScored: sim.goalsScored,
            shotsTaken: sim.shotsTaken,
            savesMade: sim.savesMade,
            topBinsCount: sim.topBinsCount,
            bestShotSpeedKmh: sim.bestShotSpeedKmh,
            freeKickPoints: 0,
            bestStreak: sim.bestStreak,
            xpEarned: xp,
          };
          sim.phase = 'finished';
          if (p1Won) strikerAudio.playVictoryFanfare(soundRef.current);
          onFinishRef.current(sim.matchSummary);
          return;
        }
      }

      // Swap turn
      if (mode === 'pass-and-play') {
        if (sim.turnRole === 'player-shoot') {
          sim.turnRole = 'p2-shoot';
        } else {
          sim.turnRole = 'player-shoot';
          sim.round += 1;
        }
      } else {
        if (sim.turnRole === 'player-shoot') {
          sim.turnRole = 'player-keep';
        } else {
          sim.turnRole = 'player-shoot';
          sim.round += 1;
        }
      }
      configureTurnSpot();
    };

    const startReplay = () => {
      const tel = sim.lastTelemetry;
      if (!tel) return;
      if (sim.phase !== 'finished' && sim.phase !== 'shot-result' && sim.phase !== 'aiming') return;
      sim.replayPrevPhase = sim.phase === 'shot-result' ? 'aiming' : sim.phase;
      sim.isReplaying = true;
      sim.spotX = tel.spotX;
      sim.spotZ = tel.spotZ;
      sim.windX = tel.windX;
      sim.windZ = tel.windZ;
      launchShot(
        {
          vx: tel.vx,
          vy: tel.vy,
          vz: tel.vz,
          spinX: tel.spinX,
          spinY: tel.spinY,
          spinZ: tel.spinZ,
          speedKmh: tel.speedKmh,
          powerPct: 80,
          curvePct: tel.curveIndex,
          liftPct: 50,
        },
        tel.isPlayerShot,
        tel.gkDiveZone
      );
      sim.gkDiveDelay = tel.gkDiveDelay;
      sim.gkDiving = false;
      sim.slowMoScale = 0.44;
      sim.lastBannerText = 'INSTANT REPLAY · SLOW-MO';
      sim.lastSubText = `${tel.speedKmh} km/h · Curve ${tel.curveIndex}%`;
    };

    // Physics step for ball + collisions (fixed substeps)
    const stepBallSubstep = (dtSub: number) => {
      const prevX = sim.bx;
      const prevY = sim.by;
      const prevZ = sim.bz;

      const velVec = _scratchV1.set(sim.vx, sim.vy, sim.vz);
      const spinVec = _scratchV2.set(sim.spinX, sim.spinY, sim.spinZ);
      const speed = velVec.length();

      _scratchCross.crossVectors(spinVec, velVec);
      const ax =
        -DRAG_COEFF * speed * sim.vx +
        MAGNUS_COEFF * _scratchCross.x +
        (sim.crossedGoalLine ? 0 : sim.windX * 0.45);
      const ay =
        -GRAVITY -
        DRAG_COEFF * speed * sim.vy +
        MAGNUS_COEFF * _scratchCross.y;
      const az =
        -DRAG_COEFF * speed * sim.vz +
        MAGNUS_COEFF * _scratchCross.z +
        (sim.crossedGoalLine ? 0 : sim.windZ * 0.45);

      sim.vx += ax * dtSub;
      sim.vy += ay * dtSub;
      sim.vz += az * dtSub;

      sim.bx += sim.vx * dtSub;
      sim.by += sim.vy * dtSub;
      sim.bz += sim.vz * dtSub;

      // Ground bounce
      if (sim.by < BALL_RADIUS) {
        sim.by = BALL_RADIUS;
        if (sim.vy < -0.8) {
          sim.vy = -sim.vy * 0.56;
          sim.vx *= 0.86;
          sim.vz *= 0.86;
          sim.spinY *= 0.65;
        } else {
          sim.vy = 0;
          sim.vx *= 0.965;
          sim.vz *= 0.965;
        }
      }

      // Wall defenders collision (if active)
      if (!sim.hitWallThisShot && sim.wallCount > 0 && Math.abs(sim.bz - sim.wallZ) < 1.2) {
        const jumpH = sim.wallJumpActive
          ? Math.sin(Math.min(1, sim.wallJumpT / 0.58) * Math.PI) * 0.42
          : 0;
        const toGoalX = -sim.spotX;
        const toGoalZ = -sim.spotZ;
        const yaw = Math.atan2(toGoalX, toGoalZ);
        const perpX = Math.cos(yaw);
        const perpZ = -Math.sin(yaw);

        for (let i = 0; i < sim.wallCount; i++) {
          const offset = (i - (sim.wallCount - 1) / 2) * 0.56;
          const dx = sim.bx - (sim.wallX + perpX * offset);
          const dz = sim.bz - (sim.wallZ + perpZ * offset);
          const distXZ = Math.hypot(dx, dz);
          if (distXZ < 0.28 + BALL_RADIUS && sim.by < 1.78 + jumpH) {
            sim.hitWallThisShot = true;
            const nx = dx / (distXZ || 1);
            const nz = dz / (distXZ || 1);
            const vn = sim.vx * nx + sim.vz * nz;
            if (vn < 0) {
              sim.vx -= 1.55 * vn * nx;
              sim.vz -= 1.55 * vn * nz;
              sim.vx *= 0.55;
              sim.vz *= 0.55;
              sim.vy += 2.2;
              strikerAudio.playSaveParry(soundRef.current);
            }
            break;
          }
        }
      }

      // Goalkeeper collision (between z = 0.05 and z = 0.95)
      if (!sim.crossedGoalLine && !sim.hitKeeperThisShot && sim.bz > -0.15 && sim.bz < 0.98) {
        const gkX = gkRig.hipPivot.position.x;
        const gkY = gkRig.hipPivot.position.y;
        // Extend hitbox laterally along dive direction to represent outstretched gloves!
        const reachBonus = sim.gkDiving
          ? sim.gkDiveZone === 'center'
            ? 0.52
            : 0.78
          : 0.44;
        const reachY = sim.gkDiving && sim.gkDiveZone === 'center' ? 0.95 : 0.72;
        const hitX = Math.abs(sim.bx - gkX) < reachBonus + BALL_RADIUS;
        const hitY = Math.abs(sim.by - gkY) < reachY + BALL_RADIUS;
        if (hitX && hitY && sim.vz < 0) {
          sim.hitKeeperThisShot = true;
          sim.vz = Math.abs(sim.vz) * 0.48 + 3.2;
          sim.vx = (sim.bx - gkX) * 5.2 + (Math.random() - 0.5) * 3.0;
          sim.vy = Math.max(1.8, sim.vy * 0.45 + 2.4);
          sim.slowMoScale = 1;
          strikerAudio.playSaveParry(soundRef.current);
          impactRing.position.set(sim.bx, sim.by, sim.bz);
          impactRing.visible = true;
          impactRingMat.color.setHex(0x38bdf8);
          sim.impactTimer = 0.42;
          finalizeOutcome('saved');
          return;
        }
      }

      // Goalposts & Crossbar collisions (at z = 0)
      if (Math.abs(sim.bz) < 0.28) {
        const postR = 0.068 + BALL_RADIUS;
        // Left & right upright posts
        for (const px of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
          if (sim.by <= GOAL_HEIGHT + 0.05) {
            const dx = sim.bx - px;
            const dz = sim.bz;
            const dist = Math.hypot(dx, dz);
            if (dist < postR) {
              const nx = dx / (dist || 1);
              const nz = dz / (dist || 1);
              const vn = sim.vx * nx + sim.vz * nz;
              if (vn < 0) {
                sim.bx = px + nx * (postR + 0.01);
                sim.bz = nz * (postR + 0.01);
                sim.vx -= 1.72 * vn * nx;
                sim.vz -= 1.72 * vn * nz;
                sim.hitPostThisShot = true;
                strikerAudio.playPostClang(soundRef.current);
                impactRing.position.set(px, sim.by, 0.05);
                impactRing.visible = true;
                impactRingMat.color.setHex(0xfacc15);
                sim.impactTimer = 0.45;
              }
            }
          }
        }
        // Crossbar
        if (Math.abs(sim.bx) <= GOAL_HALF_WIDTH + 0.06) {
          const dy = sim.by - GOAL_HEIGHT;
          const dz = sim.bz;
          const dist = Math.hypot(dy, dz);
          if (dist < postR) {
            const ny = dy / (dist || 1);
            const nz = dz / (dist || 1);
            const vn = sim.vy * ny + sim.vz * nz;
            if (vn < 0) {
              sim.by = GOAL_HEIGHT + ny * (postR + 0.01);
              sim.bz = nz * (postR + 0.01);
              sim.vy -= 1.72 * vn * ny;
              sim.vz -= 1.72 * vn * nz;
              sim.hitPostThisShot = true;
              strikerAudio.playPostClang(soundRef.current);
              impactRing.position.set(sim.bx, GOAL_HEIGHT, 0.05);
              impactRing.visible = true;
              impactRingMat.color.setHex(0xfacc15);
              sim.impactTimer = 0.45;
            }
          }
        }
      }

      // Goal Line Crossing Detection!
      if (
        !sim.crossedGoalLine &&
        prevZ >= 0 &&
        sim.bz < 0 &&
        Math.abs(sim.bx) < GOAL_HALF_WIDTH - 0.04 &&
        sim.by < GOAL_HEIGHT - 0.04
      ) {
        sim.crossedGoalLine = true;
        const isTopBins = Math.abs(sim.bx) > 2.38 && sim.by > 1.54;

        // Check Target Ring Bullseye in Free-Kick mode
        if (mode === 'freekick' && sim.targetSide) {
          const tx = sim.targetSide === 'left' ? -GOAL_HALF_WIDTH + 0.78 : GOAL_HALF_WIDTH - 0.78;
          const ty = GOAL_HEIGHT - 0.62;
          if (Math.hypot(sim.bx - tx, sim.by - ty) < 0.72) {
            sim.hitTargetThisShot = true;
          }
        }

        if (isTopBins || sim.hitTargetThisShot) {
          impactRing.position.set(sim.bx, sim.by, -0.15);
          impactRing.visible = true;
          impactRingMat.color.setHex(0xf59e0b);
          sim.impactTimer = 0.55;
        }
        finalizeOutcome(isTopBins ? 'top-bins' : 'goal');
      }

      // Dramatic Slow-Mo window just before ball reaches goal line if on frame!
      if (
        !sim.crossedGoalLine &&
        !sim.hitKeeperThisShot &&
        !sim.isReplaying &&
        sim.bz < 4.0 &&
        sim.bz > 0.25 &&
        sim.vz < -8 &&
        Math.abs(sim.bx) < GOAL_HALF_WIDTH + 0.65 &&
        sim.by < GOAL_HEIGHT + 0.45 &&
        sim.lastShotSpeedKmh >= 84
      ) {
        sim.slowMoScale = 0.52;
      }

      // Net Wall Containment once inside goal
      if (sim.crossedGoalLine) {
        if (sim.bz < -GOAL_DEPTH + BALL_RADIUS) {
          sim.bz = -GOAL_DEPTH + BALL_RADIUS;
          applyNetImpulse(world.goalRig, sim.bx, sim.by, sim.bz, Math.min(8, Math.abs(sim.vz) * 0.42));
          sim.vz = -sim.vz * 0.2;
          sim.vx *= 0.45;
          sim.vy *= 0.45;
        }
        if (sim.bx < -GOAL_HALF_WIDTH + BALL_RADIUS) {
          sim.bx = -GOAL_HALF_WIDTH + BALL_RADIUS;
          applyNetImpulse(world.goalRig, sim.bx, sim.by, sim.bz, 4.5);
          sim.vx = -sim.vx * 0.25;
        } else if (sim.bx > GOAL_HALF_WIDTH - BALL_RADIUS) {
          sim.bx = GOAL_HALF_WIDTH - BALL_RADIUS;
          applyNetImpulse(world.goalRig, sim.bx, sim.by, sim.bz, 4.5);
          sim.vx = -sim.vx * 0.25;
        }
        if (sim.by > GOAL_HEIGHT - BALL_RADIUS) {
          sim.by = GOAL_HEIGHT - BALL_RADIUS;
          applyNetImpulse(world.goalRig, sim.bx, sim.by, sim.bz, 4.5);
          sim.vy = -sim.vy * 0.25;
        }
        // Prevent ball bouncing back out across goal line
        if (prevZ < -0.1 && sim.bz > -0.1 && sim.vz > 0) {
          sim.bz = -0.12;
          sim.vz = 0;
        }
      }

      // Missed Shot Resolution (crossed past goal plane outside frame or deflected wide/stopped)
      if (!sim.shotResolved && !sim.crossedGoalLine) {
        const missedWideOrOver = sim.bz < -0.55 || Math.abs(sim.bx) > 12 || sim.by > 10;
        const stalledShort =
          sim.flightElapsed > 1.25 && Math.hypot(sim.vx, sim.vz) < 2.1;
        if (missedWideOrOver || stalledShort) {
          if (sim.hitPostThisShot) {
            finalizeOutcome('post-out');
          } else {
            strikerAudio.playMissGasp(soundRef.current);
            finalizeOutcome('missed');
          }
        }
      }
    };

    const resizeObs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resizeObs.observe(container);

    const rawGl = renderer.getContext();
    const glCtx = 'fenceSync' in rawGl ? (rawGl as WebGL2RenderingContext) : null;
    const afterDraw = (fn: () => void) => {
      if (!glCtx) {
        frameId = window.setTimeout(fn, 80);
        return;
      }
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync
          ? glCtx.clientWaitSync(sync, 0, 0)
          : glCtx.ALREADY_SIGNALED;
        if (status === glCtx.TIMEOUT_EXPIRED) {
          frameId = window.setTimeout(poll, 0);
        } else {
          if (sync) glCtx.deleteSync(sync);
          frameId = window.setTimeout(fn, 80);
        }
      };
      frameId = window.setTimeout(poll, 0);
    };

    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      sim.elapsed += rawDt;

      // Consume incoming workspace commands (Dive pick, Instant Replay, Pass & Play secret ready)
      const cmd = commandRef.current;
      if (cmd && cmd.nonce !== sim.lastCommandNonce) {
        sim.lastCommandNonce = cmd.nonce;
        if (cmd.type === 'dive' && cmd.zone) {
          if (sim.phase === 'keeper-ready') {
            sim.gkSelectedDive = cmd.zone;
          } else if (mode === 'pass-and-play' && sim.phase === 'aiming') {
            sim.gkPassSecretZone = cmd.zone;
            sim.passAndPlaySecretReady = true;
          }
        } else if (cmd.type === 'replay') {
          startReplay();
        }
      }

      // Blitz Countdown Timer
      if (mode === 'blitz' && sim.phase !== 'finished' && !sim.isReplaying) {
        sim.blitzTimeLeftSec = Math.max(0, sim.blitzTimeLeftSec - rawDt);
        if (sim.blitzTimeLeftSec <= 0 && sim.phase === 'aiming') {
          advanceTurnOrFinish();
        }
      }

      // Keeper Ready Countdown (AI Penalty Kick Wind-up)
      if (sim.phase === 'keeper-ready') {
        sim.keeperWindowRemainingSec = Math.max(0, sim.keeperWindowRemainingSec - rawDt);
        if (sim.keeperWindowRemainingSec <= 0 && sim.aiShotPlanned) {
          const shot = sim.aiShotPlanned;
          sim.aiShotPlanned = null;
          launchShot(shot, false);
        }
      }

      // Ball Flight Physics
      if (sim.phase === 'ball-in-flight') {
        const simDt = rawDt * sim.slowMoScale;
        sim.flightElapsed += simDt;
        const substeps = 4;
        const dtSub = simDt / substeps;
        for (let s = 0; s < substeps; s++) {
          stepBallSubstep(dtSub);
        }

        // Delayed Goalkeeper Dive Trigger
        if (!sim.gkDiving && sim.flightElapsed >= sim.gkDiveDelay) {
          sim.gkDiving = true;
          sim.gkDiveElapsed = 0;
        }
        if (sim.gkDiving) {
          sim.gkDiveElapsed += simDt * (diffSpec.keeperSpeed / 6.2);
        }

        // Update ball transform + real 3D spin visuals
        ballRig.root.position.set(sim.bx, sim.by, sim.bz);
        const rotSpeed = Math.hypot(sim.spinX, sim.spinY, sim.spinZ) + Math.hypot(sim.vx, sim.vz) * 0.4;
        if (rotSpeed > 0.1) {
          _scratchAxis
            .set(
              -sim.vz * 0.4 + sim.spinX,
              sim.spinY,
              sim.vx * 0.4 + sim.spinZ
            )
            .normalize();
          _scratchQuat.setFromAxisAngle(_scratchAxis, rotSpeed * simDt);
          ballRig.mesh.quaternion.premultiply(_scratchQuat);
        }

        const height01 = THREE.MathUtils.clamp((sim.by - BALL_RADIUS) / 3.0, 0, 1);
        ballRig.shadow.position.set(sim.bx, 0.015, sim.bz);
        ballRig.shadow.scale.setScalar(1 + height01 * 0.55);
        (ballRig.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - height01 * 0.68);

        // Drop visual flight trail dots
        sim.trailAccum += simDt;
        if (sim.trailAccum >= 0.025) {
          sim.trailAccum = 0;
          const m = trailDots[sim.trailCursor];
          sim.trailCursor = (sim.trailCursor + 1) % TRAIL_MAX;
          m.position.set(sim.bx, sim.by, sim.bz);
          m.visible = true;
        }

        // Wall Defender Jump
        if (sim.wallJumpActive) {
          sim.wallJumpT += simDt;
          const jLift =
            sim.wallJumpT < 0.58 ? Math.sin((sim.wallJumpT / 0.58) * Math.PI) * 0.44 : 0;
          for (let i = 0; i < sim.wallCount; i++) {
            wallRigs[i].bodyPivot.position.y = jLift;
          }
        }

        if (sim.flightElapsed > 3.6 && !sim.shotResolved) {
          finalizeOutcome('missed');
        }
      }

      // Shot Result Hold Timer (continues gentle ball roll inside net!)
      if (sim.phase === 'shot-result') {
        const substeps = 2;
        const dtSub = rawDt / substeps;
        for (let s = 0; s < substeps; s++) {
          stepBallSubstep(dtSub);
        }
        ballRig.root.position.set(sim.bx, sim.by, sim.bz);
        ballRig.shadow.position.set(sim.bx, 0.015, sim.bz);
        if (sim.gkDiving) {
          sim.gkDiveElapsed += rawDt;
        }
        sim.shotResultTimer -= rawDt;
        if (sim.shotResultTimer <= 0) {
          advanceTurnOrFinish();
        }
      }

      // Animate Goalkeeper Pose
      poseGoalkeeper(
        gkRig,
        sim.gkDiving ? sim.gkDiveZone : 'ready',
        sim.elapsed,
        Math.min(1, sim.gkDiveElapsed / 0.46),
        rawDt
      );

      // Step Deformable Goal Net Physics
      stepNetPhysics(world.goalRig, rawDt);

      // Impact Flash Ring Animation
      if (sim.impactTimer > 0) {
        sim.impactTimer = Math.max(0, sim.impactTimer - rawDt);
        const t = 1 - sim.impactTimer / 0.5;
        impactRing.scale.setScalar(1 + t * 2.8);
        impactRingMat.opacity = Math.max(0, 1 - t);
        if (sim.impactTimer <= 0) impactRing.visible = false;
      }

      // Corner Flags Breeze
      for (let i = 0; i < world.flagCloths.length; i++) {
        world.flagCloths[i].rotation.y = Math.sin(sim.elapsed * 4.5 + i) * 0.24;
      }

      // Crowd Wave / Goal Celebration Jump
      if (sim.crowdCheerTimer > 0) {
        sim.crowdCheerTimer = Math.max(0, sim.crowdCheerTimer - rawDt);
        for (let i = 0; i < world.crowdBaseTransforms.length; i++) {
          const c = world.crowdBaseTransforms[i];
          const bounce = Math.abs(Math.sin(sim.elapsed * 11 + c.phase)) * 0.42;
          _scratchDummy.position.set(c.x, c.y + bounce, c.z);
          _scratchDummy.rotation.set(0, c.rotY, 0);
          _scratchDummy.updateMatrix();
          world.crowdMesh.setMatrixAt(i, _scratchDummy.matrix);
        }
        world.crowdMesh.instanceMatrix.needsUpdate = true;
      }

      // Target ring subtle spin
      if (world.goalRig.leftTarget.visible) {
        world.goalRig.leftTarget.rotation.z = sim.elapsed * 1.4;
        world.goalRig.rightTarget.rotation.z = -sim.elapsed * 1.4;
      }

      // Dynamic Camera Tracking
      const camMode = cameraModeRef.current;
      if (sim.turnRole === 'player-keep' && (sim.phase === 'keeper-ready' || sim.phase === 'ball-in-flight' || sim.phase === 'shot-result')) {
        // Behind-the-keeper / near-goal dramatic defending camera
        if (camMode === 'keeper') {
          _scratchCamPos.set(0, 1.85, -3.35);
          _scratchCamLook.set(sim.bx * 0.5, Math.max(0.8, sim.by), Math.max(0, sim.bz));
        } else {
          _scratchCamPos.set(1.6, 2.35, -4.4);
          _scratchCamLook.set(sim.bx * 0.55, 1.05, Math.min(11, sim.bz * 0.8));
        }
      } else if (sim.phase === 'ball-in-flight' || sim.phase === 'shot-result') {
        if (sim.isReplaying) {
          // Sweeping broadcast slow-mo angle
          _scratchCamPos.set(
            sim.spotX * 0.35 + (sim.spotX >= 0 ? -5.8 : 5.8),
            2.45,
            Math.max(4.5, sim.bz * 0.45 + 3.2)
          );
          _scratchCamLook.set(sim.bx * 0.75, Math.max(0.95, sim.by * 0.8), Math.min(2, sim.bz * 0.5));
        } else if (camMode === 'broadcast') {
          _scratchCamPos.set(9.5, 4.6, sim.bz * 0.45 + 7.2);
          _scratchCamLook.set(sim.bx * 0.7, Math.max(1.0, sim.by * 0.8), Math.max(-1, sim.bz * 0.3));
        } else if (camMode === 'keeper') {
          _scratchCamPos.set(0, 1.85, -3.5);
          _scratchCamLook.set(sim.bx * 0.55, Math.max(0.9, sim.by), sim.bz);
        } else {
          // Striker Follow Cam tracks flight into top bins!
          const followZ = Math.max(4.8, sim.bz + 5.2);
          _scratchCamPos.set(sim.bx * 0.55, 2.25 + sim.by * 0.25, followZ);
          _scratchCamLook.set(sim.bx * 0.65, 1.15 + sim.by * 0.2, Math.min(0, sim.bz - 2.0));
        }
      } else {
        // Pre-kick Aiming Camera behind the ball pointing smoothly at the goal
        const toGoalX = -sim.spotX;
        const toGoalZ = -sim.spotZ;
        const len = Math.hypot(toGoalX, toGoalZ) || 1;
        const backX = -(toGoalX / len) * 5.2;
        const backZ = -(toGoalZ / len) * 5.2;
        if (camMode === 'broadcast') {
          _scratchCamPos.set(sim.spotX + 8.5, 4.8, sim.spotZ + 5.5);
          _scratchCamLook.set(sim.spotX * 0.3, 1.15, sim.spotZ * 0.25);
        } else if (camMode === 'keeper') {
          _scratchCamPos.set(0, 1.85, -3.5);
          _scratchCamLook.set(sim.spotX * 0.5, 1.0, sim.spotZ);
        } else {
          _scratchCamPos.set(sim.spotX + backX, 2.18, sim.spotZ + backZ);
          _scratchCamLook.set(sim.spotX * 0.22, 1.2, 0.5);
        }
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _scratchCamPos.x, 7.5, rawDt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _scratchCamPos.y, 7.5, rawDt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _scratchCamPos.z, 7.5, rawDt);
      camera.lookAt(_scratchCamLook);

      // Throttled HUD Snapshots (~15fps or immediate on phase/outcome change)
      sim.hudAccum += rawDt;
      if (sim.hudAccum >= 0.065) {
        sim.hudAccum = 0;
        onHudRef.current({
          mode,
          phase: sim.phase,
          turnRole: sim.turnRole,
          round: sim.round,
          maxRounds: sim.maxRounds,
          isSuddenDeath: sim.isSuddenDeath,
          p1Score: sim.p1Score,
          aiScore: sim.aiScore,
          p1History: [...sim.p1History],
          aiHistory: [...sim.aiHistory],
          freeKickScore: sim.freeKickScore,
          freeKickLives: sim.freeKickLives,
          freeKickStreak: sim.freeKickStreak,
          freeKickLevel: sim.freeKickLevel,
          blitzTimeLeftSec: Math.ceil(sim.blitzTimeLeftSec),
          blitzGoals: sim.blitzGoals,
          blitzCombo: sim.blitzCombo,
          windMps: sim.windMps,
          windDirLabel: sim.windDirLabel,
          kickDistanceM: Math.round(Math.hypot(sim.spotX, sim.spotZ)),
          lastOutcome: sim.lastOutcome,
          lastBannerText: sim.lastBannerText,
          lastSubText: sim.lastSubText,
          lastShotSpeedKmh: sim.lastShotSpeedKmh,
          lastCurvePts: sim.lastCurvePts,
          aimPreview: { ...sim.aimPreview },
          keeperWindowRemainingSec: sim.keeperWindowRemainingSec,
          selectedDive: sim.gkSelectedDive,
          passAndPlaySecretReady: sim.passAndPlaySecretReady,
          canReplay: Boolean(sim.lastTelemetry) && !sim.isReplaying,
          isReplaying: sim.isReplaying,
          matchSummary: sim.matchSummary,
        });
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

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

      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);

      for (const d of world.disposables) d.dispose();
      for (const d of gkRig.disposables) d.dispose();
      for (const wr of wallRigs) {
        for (const d of wr.disposables) d.dispose();
      }
      ballRig.texture.dispose();
      ballRig.material.dispose();
      shadowTex.dispose();
      envRT.dispose();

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
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [ballId, difficulty, mode, runNonce, stadiumTheme]);

  return <div ref={mountRef} className="w-full h-full select-none touch-none" />;
};
