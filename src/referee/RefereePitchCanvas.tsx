import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  REFEREE_DIFFICULTIES,
  type CardSanction,
  type FoulDecision,
  type MatchIncidentLogEntry,
  type PitchIncident,
  type RefereeDifficulty,
  type RefereeHudSnapshot,
  type RefereeMatchSummary,
  type RefereeMode,
  type RefereeWeather,
  type SimPlayer,
} from '../types/referee';
import { refereeAudio } from '../utils/refereeAudio';
import {
  BALL_RADIUS,
  buildFirstPersonRefHandsRig,
  buildRainWeatherSystem,
  buildRefereeStadiumWorld3D,
  buildSoccerActorRig,
  buildTurfSprayPool,
  buildVanishingFoamSystem,
  createContactShadowTexture,
  createFootballTexture,
  pitchToWorldX,
  pitchToWorldZ,
  worldToPitchX,
  worldToPitchY,
  type RefActorRig,
} from './refereeModels';
import { applySoccerPose, resolveIncidentPoseKinds } from './refereePoses';
import {
  createInitialPlayers,
  evaluateRefereeDecision,
  formatCallLabel,
  generateFlashpointIncident,
} from './refereeSimulation';

export type RefereeCameraMode = 'pov' | 'follow' | 'broadcast' | 'tactical';

export interface RefereeCommand {
  type:
    | 'whistle'
    | 'advantage'
    | 'decide'
    | 'open-var'
    | 'close-var'
    | 'toggle-auto-track'
    | 'resume-second-half'
    | 'spray-foam'
    | 'calm-captain'
    | 'book-dissent'
    | 'summon-physio'
    | 'retake-penalty';
  call?: FoulDecision;
  card?: CardSanction;
  nonce: number;
}

interface RefereePitchCanvasProps {
  mode: RefereeMode;
  difficulty: RefereeDifficulty;
  weather?: RefereeWeather;
  cameraMode?: RefereeCameraMode;
  povLookAssist?: boolean;
  selectedCard?: CardSanction;
  soundEnabled: boolean;
  runNonce: number;
  command: RefereeCommand | null;
  onHudUpdate: (hud: RefereeHudSnapshot) => void;
  onHalfTime: (addedMin: number) => void;
  onMatchFinished: (summary: RefereeMatchSummary) => void;
  onOpenVar: (incident: PitchIncident) => void;
}

// Pre-allocated math helpers outside render loop (zero GC)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 0, 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _dummyCrowd = new THREE.Object3D();
const _rollAxis = new THREE.Vector3();
const _rollQuat = new THREE.Quaternion();

export const RefereePitchCanvas: React.FC<RefereePitchCanvasProps> = ({
  mode,
  difficulty,
  weather = 'auto',
  cameraMode = 'pov',
  povLookAssist = true,
  selectedCard = 'none',
  soundEnabled,
  runNonce,
  command,
  onHudUpdate,
  onHalfTime,
  onMatchFinished,
  onOpenVar,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraModeRef = useRef<RefereeCameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const povLookAssistRef = useRef<boolean>(povLookAssist);
  povLookAssistRef.current = povLookAssist;
  const selectedCardRef = useRef<CardSanction>(selectedCard);
  selectedCardRef.current = selectedCard;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const onHudRef = useRef(onHudUpdate);
  onHudRef.current = onHudUpdate;
  const onHalfTimeRef = useRef(onHalfTime);
  onHalfTimeRef.current = onHalfTime;
  const onFinishRef = useRef(onMatchFinished);
  onFinishRef.current = onMatchFinished;
  const onOpenVarRef = useRef(onOpenVar);
  onOpenVarRef.current = onOpenVar;
  const commandRef = useRef<RefereeCommand | null>(command);
  commandRef.current = command;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const resolvedWeather: 'clear' | 'rain' | 'fog' =
      weather === 'auto'
        ? mode === 'derby'
          ? 'fog'
          : mode === 'cup-final'
          ? Math.random() < 0.55
            ? 'rain'
            : 'clear'
          : Math.random() < 0.28
          ? 'rain'
          : 'clear'
        : weather;

    const diffSpec =
      REFEREE_DIFFICULTIES.find((d) => d.id === difficulty) ?? REFEREE_DIFFICULTIES[1];
    const players: SimPlayer[] = createInitialPlayers();

    // Detect software WebGL once for rendering cost pacing only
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
    renderer.toneMappingExposure =
      resolvedWeather === 'rain' ? 1.12 : mode === 'derby' ? 1.05 : 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = container.clientWidth || 760;
    const initH = container.clientHeight || 475;
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const bgHex =
      resolvedWeather === 'fog'
        ? 0x161922
        : mode === 'derby'
        ? 0x171210
        : mode === 'cup-final'
        ? 0x081124
        : 0x0b1526;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(
      bgHex,
      resolvedWeather === 'fog' ? 32 : 82,
      resolvedWeather === 'fog' ? 128 : 225
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(64, initW / initH, 0.14, 340);
    scene.add(camera);
    camera.position.set(0, 1.88, 12);
    _currentLook.set(0, 1.1, 0);
    camera.lookAt(_currentLook);

    // Balanced 3-Point Stadium Lighting
    const hemi = new THREE.HemisphereLight(
      resolvedWeather === 'rain' ? 0xbae6fd : mode === 'derby' ? 0xfde68a : 0x93c5fd,
      0x143820,
      resolvedWeather === 'fog' ? 0.85 : 0.96
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, resolvedWeather === 'rain' ? 2.2 : 2.05);
    keyLight.position.set(34, 58, 42);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 175;
    keyLight.shadow.camera.left = -65;
    keyLight.shadow.camera.right = 65;
    keyLight.shadow.camera.top = 48;
    keyLight.shadow.camera.bottom = -48;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.78);
    rimLight.position.set(-48, 32, -46);
    scene.add(rimLight);

    const disposables: { dispose: () => void }[] = [envRT];
    const shadowTex = createContactShadowTexture();
    disposables.push(shadowTex);

    // Build Upgraded Architectural Stadium World
    const stadium = buildRefereeStadiumWorld3D({ mode, maxAniso, shadowTex });
    if (resolvedWeather === 'rain') {
      stadium.turfMat.roughness = 0.42;
      stadium.turfMat.metalness = 0.08;
    }
    scene.add(stadium.root);
    disposables.push(...stadium.disposables);

    // Build 22 Upgraded 14-Part 3D Players (Squad Numbers, Captain Bands, Diverse Hair)
    const playerRigs = new Map<string, { rig: RefActorRig; prevX: number; prevZ: number; yaw: number }>();
    const skinTones = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
    const hairTones = [0x1c1917, 0x451a03, 0xd97706, 0x09090b];

    players.forEach((p, idx) => {
      const isGk = p.role === 'gk';
      const rig = buildSoccerActorRig({
        jerseyHex: isGk
          ? p.team === 'home'
            ? 0xf59e0b
            : 0x10b981
          : p.team === 'home'
          ? 0xdc2626
          : 0x0284c7,
        shortsHex: p.team === 'home' ? 0xf8fafc : 0x0f172a,
        skinHex: skinTones[idx % skinTones.length],
        hairHex: hairTones[idx % hairTones.length],
        squadNumber: p.number,
        hairStyle: idx % 4,
        isCaptain: p.number === 4 || p.number === 6,
        isKeeper: isGk,
        shadowTex,
      });
      const wx = pitchToWorldX(p.x);
      const wz = pitchToWorldZ(p.y);
      rig.root.position.set(wx, 0, wz);
      scene.add(rig.root);
      disposables.push(...rig.disposables);
      playerRigs.set(p.id, {
        rig,
        prevX: wx,
        prevZ: wz,
        yaw: p.team === 'home' ? Math.PI / 2 : -Math.PI / 2,
      });
    });

    // Build 3rd-Person Center Referee Rig
    const refRig = buildSoccerActorRig({
      jerseyHex: 0xfacc15,
      shortsHex: 0x09090b,
      skinHex: 0xf1c27d,
      hairHex: 0x27272a,
      isReferee: true,
      showCardProp: true,
      shadowTex,
      scale: 1.06,
    });
    scene.add(refRig.root);
    disposables.push(...refRig.disposables);

    // First-Person Referee Hands (SmartWatch + Whistle + Spray Can + Yellow/Red Card)
    const fpsHands = buildFirstPersonRefHandsRig();
    camera.add(fpsHands.root);
    disposables.push(...fpsHands.disposables);

    // Turf Splash Particles, Vanishing Foam & Rain Streaks
    const turfSpray = buildTurfSprayPool();
    scene.add(turfSpray.mesh);
    disposables.push(...turfSpray.disposables);

    const vanishingFoam = buildVanishingFoamSystem();
    scene.add(vanishingFoam.root);
    disposables.push(...vanishingFoam.disposables);

    const rainSystem = buildRainWeatherSystem();
    scene.add(rainSystem.mesh);
    disposables.push(...rainSystem.disposables);

    // Referee Sightline Wedge on Turf
    const wedgeGeo = new THREE.CircleGeometry(14, 24, -0.34, 0.68);
    const wedgeMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const refSightWedge = new THREE.Mesh(wedgeGeo, wedgeMat);
    refSightWedge.rotation.x = -Math.PI / 2;
    refSightWedge.position.y = 0.04;
    scene.add(refSightWedge);
    disposables.push(wedgeGeo, wedgeMat);

    // 3D Match Ball + Contact Shadow
    const ballTex = createFootballTexture(maxAniso);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: resolvedWeather === 'rain' ? 0.25 : 0.42,
      metalness: 0.08,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const bShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    const bShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const ballShadow = new THREE.Mesh(bShadowGeo, bShadowMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.03;
    scene.add(ballShadow);
    disposables.push(ballTex, ballGeo, ballMat, bShadowGeo, bShadowMat);

    // Active Flashpoint 3D Beacon + Expanding Impact Shockwave Ring
    const beaconGroup = new THREE.Group();
    beaconGroup.visible = false;
    const beaconRingGeo = new THREE.RingGeometry(1.75, 2.2, 32);
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.06;

    const beaconConeGeo = new THREE.CylinderGeometry(0.95, 1.75, 3.2, 24, 1, true);
    const beaconConeMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const beaconCone = new THREE.Mesh(beaconConeGeo, beaconConeMat);
    beaconCone.position.y = 1.65;
    beaconGroup.add(beaconRing, beaconCone);
    scene.add(beaconGroup);

    const shockGeo = new THREE.RingGeometry(0.5, 0.95, 28);
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const impactShockRing = new THREE.Mesh(shockGeo, shockMat);
    impactShockRing.rotation.x = -Math.PI / 2;
    impactShockRing.position.y = 0.07;
    impactShockRing.visible = false;
    scene.add(impactShockRing);
    disposables.push(beaconRingGeo, beaconRingMat, beaconConeGeo, beaconConeMat, shockGeo, shockMat);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const keys = { w: false, a: false, s: false, d: false, q: false, e: false, shift: false };
    let pointerTarget: { x: number; y: number } | null = null;
    let isPointerDown = false;
    let isDraggingLook = false;
    let downX = 0;
    let downY = 0;
    let lastPtrX = 0;
    let lastPtrY = 0;

    const sim = {
      matchClockSec: 0,
      matchMinute: 0,
      half: 1 as 1 | 2,
      halftimePaused: false,
      finished: false,
      addedTimeMin: 0,
      pendingStoppageSec: 0,
      homeScore: 0,
      awayScore: 0,
      homeHeat: mode === 'derby' ? 32 : 14,
      awayHeat: mode === 'derby' ? 34 : 14,
      homeManagerMood: 'calm' as RefereeHudSnapshot['homeManagerMood'],
      awayManagerMood: 'calm' as RefereeHudSnapshot['awayManagerMood'],
      crowdRespect: 78,
      credibility: 84,
      positioningAccum: 0,
      positioningSamples: 0,
      decisionsTotal: 0,
      decisionsCorrect: 0,
      varOverturns: 0,
      yellowsIssued: 0,
      redsIssued: 0,
      penaltiesAwarded: 0,
      gauntletIndex: 0,
      gauntletTotal: 10,

      ballX: 52.5,
      ballY: 34,
      ballZ: BALL_RADIUS,
      ballTargetX: 52.5,
      ballTargetY: 34,
      ballPassTimer: 0,
      refX: 52.5,
      refY: 45,
      refYaw: Math.PI,
      refLookPitch: -0.09,
      manualLookHoldTimer: 0,
      refStamina: 100,
      autoTrackRef: false,
      cardRaiseTimer: 0,
      cardRaiseType: 'yellow' as 'yellow' | 'red',
      whistleBlowTimer: 0,
      advantageArmTimer: 0,
      sprayCanAnimTimer: 0,
      tvSignalTimer: 0,
      headBobPhase: 0,

      activeIncident: null as PitchIncident | null,
      incidentAnimTime: 0,
      impactSprayFired: false,
      incidentWindowLeft: 0,
      nextIncidentTimer: mode === 'var-gauntlet' ? 0.6 : 3.8,
      whistlePaused: false,
      varOpen: false,
      varWalkingToBooth: false,
      varWalkTimer: 0,
      varUsedForCurrent: false,
      advantageActive: false,
      advantageTeam: null as 'home' | 'away' | null,
      advantageSecondsLeft: 0,
      advantageIncident: null as PitchIncident | null,
      penaltyKickAnim: null as {
        team: 'home' | 'away';
        timer: number;
        scored: boolean;
        goalX: number;
      } | null,

      // Interactive Referee Mechanics State
      freeKickWallPending: false,
      sprayApplied: false,
      freeKickWallTimer: 0,
      freeKickSpot: { x: 52.5, y: 34, dir: 1 },
      wallPlayerIds: [] as string[],

      swarmActive: false,
      swarmTeam: null as 'home' | 'away' | null,
      swarmTimer: 0,
      swarmPlayerIds: [] as string[],

      injuredPlayerId: null as string | null,
      injuredPlayerName: null as string | null,
      injuredTimer: 0,
      injuredPos: { x: 52.5, y: 34 },
      physioSprintTimer: 0,

      keeperEncroachedPending: false,
      keeperEncroachTimer: 0,

      headsetAlert: null as string | null,
      headsetTimer: 0,
      linesmanFlagSide: null as 'north' | 'south' | null,
      linesmanFlagTimer: 0,

      goalLineAlert: null as { verdict: 'GOAL' | 'NO GOAL'; marginMm: number } | null,
      goalLineTimer: 0,
      nextGoalLineCheckTimer: 16 + Math.random() * 14,

      // Cup Final Penalty Shootout
      shootoutActive: false,
      shootoutHome: 0,
      shootoutAway: 0,
      shootoutRound: 1,
      shootoutTurnTeam: 'home' as 'home' | 'away',
      shootoutKickTimer: 0,

      liveBanner:
        mode === 'var-gauntlet'
          ? 'VAR Crisis Gauntlet — Inspect & Rule!'
          : 'You Are the Referee! Command the Pitch.',
      liveSubtext:
        mode === 'var-gauntlet'
          ? 'Walk to the pitchside VAR booth (V) & inspect 3D fouls'
          : 'WASD Run · Drag Look · Space Whistle · K Spray · C Calm · M Physio · V VAR',
      incidentLog: [] as MatchIncidentLogEntry[],
      lastCommandNonce: -1,
      hudAccum: 0,
      elapsed: 0,
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.w = true;
      if (k === 's' || k === 'arrowdown') keys.s = true;
      if (k === 'a' || k === 'arrowleft') keys.a = true;
      if (k === 'd' || k === 'arrowright') keys.d = true;
      if (k === 'q') keys.q = true;
      if (k === 'e') keys.e = true;
      if (k === 'shift') keys.shift = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.w = false;
      if (k === 's' || k === 'arrowdown') keys.s = false;
      if (k === 'a' || k === 'arrowleft') keys.a = false;
      if (k === 'd' || k === 'arrowright') keys.d = false;
      if (k === 'q') keys.q = false;
      if (k === 'e') keys.e = false;
      if (k === 'shift') keys.shift = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const handlePointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      isDraggingLook = false;
      downX = e.clientX;
      downY = e.clientY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isPointerDown) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
        isDraggingLook = true;
      }
      if (isDraggingLook && cameraModeRef.current === 'pov') {
        sim.refYaw -= dx * 0.0055;
        sim.refLookPitch = THREE.MathUtils.clamp(sim.refLookPitch - dy * 0.0042, -0.58, 0.36);
        sim.manualLookHoldTimer = 2.5;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      renderer.domElement.style.cursor = cameraModeRef.current === 'pov' ? 'grab' : 'crosshair';
      if (isPointerDown && !isDraggingLook) {
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        _ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        _raycaster.setFromCamera(_ndc, camera);
        if (_raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
          const px = worldToPitchX(_hitPoint.x);
          const py = worldToPitchY(_hitPoint.z);
          if (px >= 1 && px <= 104 && py >= 1 && py <= 67) {
            pointerTarget = { x: px, y: py };
            sim.autoTrackRef = false;
          }
        }
      }
      isPointerDown = false;
      isDraggingLook = false;
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 760;
      const h = container.clientHeight || 475;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    const updateManagerMood = (heat: number): RefereeHudSnapshot['homeManagerMood'] => {
      if (heat >= 80) return 'furious';
      if (heat >= 52) return 'agitated';
      return 'calm';
    };

    const finishMatch = () => {
      if (sim.finished) return;
      sim.finished = true;
      sim.whistleBlowTimer = 1.2;
      refereeAudio.playFullTimeWhistle(soundRef.current);
      const acc =
        sim.decisionsTotal > 0
          ? Math.round((sim.decisionsCorrect / sim.decisionsTotal) * 100)
          : 100;
      const posPct =
        sim.positioningSamples > 0
          ? Math.round(sim.positioningAccum / sim.positioningSamples)
          : 88;
      const grade: RefereeMatchSummary['grade'] =
        acc >= 92 && sim.credibility >= 82
          ? 'S+'
          : acc >= 80
          ? 'A'
          : acc >= 66
          ? 'B'
          : acc >= 50
          ? 'C'
          : 'D';
      const xp =
        30 +
        sim.decisionsCorrect * 8 +
        sim.varOverturns * 10 +
        (grade === 'S+' ? 50 : grade === 'A' ? 28 : 12);

      const shootoutSuffix =
        sim.shootoutActive || sim.shootoutHome !== sim.shootoutAway
          ? ` (${sim.shootoutHome}–${sim.shootoutAway} Pens)`
          : '';

      onFinishRef.current({
        mode,
        difficulty,
        finalScoreText: `HOME ${sim.homeScore} – ${sim.awayScore} AWAY${shootoutSuffix}`,
        grade,
        accuracyPct: acc,
        decisionsCorrect: sim.decisionsCorrect,
        decisionsTotal: sim.decisionsTotal,
        varOverturns: sim.varOverturns,
        yellowsIssued: sim.yellowsIssued,
        redsIssued: sim.redsIssued,
        penaltiesAwarded: sim.penaltiesAwarded,
        positioningPct: posPct,
        crowdRespect: Math.round(sim.crowdRespect),
        xpEarned: xp,
        incidentLog: [...sim.incidentLog],
      });
    };

    const triggerPenaltyKickSequence = (attackingTeam: 'home' | 'away', spotX: number, goalX: number) => {
      const scored = Math.random() < 0.78;
      sim.ballX = spotX;
      sim.ballY = 34;
      sim.penaltyKickAnim = {
        team: attackingTeam,
        timer: 1.75,
        scored,
        goalX,
      };
      // Keeper encroachment chance (spot and retake!)
      if (Math.random() < 0.42) {
        sim.keeperEncroachedPending = true;
        sim.keeperEncroachTimer = 3.2;
        sim.liveBanner = 'WATCH THE GOALKEEPER LINE!';
        sim.liveSubtext = 'Keeper jumped early off the line! Hit Retake (R) or allow!';
      }
      if (scored) {
        if (!sim.shootoutActive) {
          if (attackingTeam === 'home') sim.homeScore += 1;
          else sim.awayScore += 1;
        } else {
          if (attackingTeam === 'home') sim.shootoutHome += 1;
          else sim.shootoutAway += 1;
        }
        refereeAudio.playCrowdReaction(soundRef.current, 'cheer');
      } else {
        refereeAudio.playCrowdReaction(soundRef.current, 'boo');
      }
    };

    const resolveActiveIncident = (call: FoulDecision, card: CardSanction) => {
      const inc = sim.activeIncident;
      if (!inc) return;

      let effectiveCard: CardSanction = card;
      const offender = players.find((p) => p.id === inc.offenderId);
      if (offender && card === 'yellow' && offender.yellowCards >= 1) {
        effectiveCard = 'red';
      }

      const dist = Math.hypot(sim.refX - inc.x, sim.refY - inc.y);
      const posScore = Math.max(40, Math.min(100, Math.round(115 - dist * 2.1)));
      sim.positioningAccum += posScore;
      sim.positioningSamples += 1;

      const evalRes = evaluateRefereeDecision({
        incident: inc,
        call,
        card: effectiveCard,
        usedVar: sim.varUsedForCurrent,
        difficulty,
        distanceMeters: dist,
      });

      sim.decisionsTotal += 1;
      if (evalRes.verdict === 'spot-on' || evalRes.verdict === 'acceptable') {
        sim.decisionsCorrect += 1;
      }
      if (sim.varUsedForCurrent && (evalRes.verdict === 'spot-on' || evalRes.verdict === 'acceptable')) {
        sim.varOverturns += 1;
      }

      if (effectiveCard === 'yellow' || effectiveCard === 'red') {
        sim.cardRaiseTimer = 1.95;
        sim.cardRaiseType = effectiveCard;
      }
      if (call === 'play-on' || call === 'advantage') {
        sim.advantageArmTimer = 1.3;
      }

      if (offender && inc.category !== 'dissent') {
        if (effectiveCard === 'yellow') {
          offender.yellowCards += 1;
          sim.yellowsIssued += 1;
          refereeAudio.playCardSnap(soundRef.current, false);
        } else if (effectiveCard === 'red') {
          offender.redCarded = true;
          sim.redsIssued += 1;
          refereeAudio.playCardSnap(soundRef.current, true);
        }
      } else if (inc.category === 'dissent') {
        if (effectiveCard === 'yellow') {
          sim.yellowsIssued += 1;
          refereeAudio.playCardSnap(soundRef.current, false);
        } else if (effectiveCard === 'red') {
          sim.redsIssued += 1;
          if (inc.teamAtFault === 'home') sim.homeManagerMood = 'sent-off';
          else sim.awayManagerMood = 'sent-off';
          refereeAudio.playCardSnap(soundRef.current, true);
        }
      }

      // Free-Kick Vanishing Foam Wall Opportunity
      if (call === 'free-kick' && !inc.inPenaltyBox && mode !== 'var-gauntlet') {
        const atkDir = inc.teamAtFault === 'home' ? -1 : 1;
        const wallPool = players
          .filter((p) => p.team === inc.teamAtFault && !p.redCarded && p.role !== 'gk')
          .slice(0, 3)
          .map((p) => p.id);
        sim.freeKickWallPending = true;
        sim.sprayApplied = false;
        sim.freeKickWallTimer = 6.5;
        sim.freeKickSpot = { x: inc.x, y: inc.y, dir: atkDir };
        sim.wallPlayerIds = wallPool;
      }

      // Swarming Confrontation on Red / Harsh / High-Heat Calls
      if (
        (effectiveCard === 'red' ||
          effectiveCard === 'yellow' ||
          sim.homeHeat >= 58 ||
          sim.awayHeat >= 58) &&
        mode !== 'var-gauntlet'
      ) {
        const swarmTeam = inc.teamAtFault;
        const swarmPool = players
          .filter((p) => p.team === swarmTeam && !p.redCarded && p.role !== 'gk')
          .slice(0, 3)
          .map((p) => p.id);
        if (swarmPool.length > 0) {
          sim.swarmActive = true;
          sim.swarmTeam = swarmTeam;
          sim.swarmTimer = 6.2;
          sim.swarmPlayerIds = swarmPool;
        }
      }

      // Injured Player Treatment on Severe Challenges
      if (
        inc.evidence.contactSeverity >= 76 &&
        (inc.category === 'tackle' || inc.category === 'penalty-box') &&
        mode !== 'var-gauntlet'
      ) {
        sim.injuredPlayerId = inc.victimId;
        sim.injuredPlayerName = inc.victimName;
        sim.injuredTimer = 7.0;
        sim.injuredPos = { x: inc.x, y: inc.y };
      }

      if (call === 'goal-stands' && inc.category === 'offside') {
        if (inc.teamAtFault === 'home') sim.homeScore += 1;
        else sim.awayScore += 1;
        refereeAudio.playCrowdReaction(soundRef.current, 'cheer');
      } else if (call === 'penalty') {
        sim.penaltiesAwarded += 1;
        const attackingTeam = inc.teamAtFault === 'home' ? 'away' : 'home';
        const goalX = inc.x >= 52.5 ? 105 : 0;
        const spotX = inc.x >= 52.5 ? 94 : 11;
        triggerPenaltyKickSequence(attackingTeam, spotX, goalX);
      } else if (evalRes.crowdDelta < 0) {
        refereeAudio.playCrowdReaction(soundRef.current, 'boo');
      }

      sim.crowdRespect = Math.max(0, Math.min(100, sim.crowdRespect + evalRes.crowdDelta));
      sim.credibility = Math.max(0, Math.min(100, sim.credibility + evalRes.credibilityDelta));
      if (inc.teamAtFault === 'home') {
        sim.homeHeat = Math.max(5, Math.min(100, sim.homeHeat + evalRes.heatDelta));
        if (sim.homeManagerMood !== 'sent-off') sim.homeManagerMood = updateManagerMood(sim.homeHeat);
      } else {
        sim.awayHeat = Math.max(5, Math.min(100, sim.awayHeat + evalRes.heatDelta));
        if (sim.awayManagerMood !== 'sent-off') sim.awayManagerMood = updateManagerMood(sim.awayHeat);
      }

      sim.incidentLog.unshift({
        id: inc.id,
        minute: inc.minute,
        title: inc.title,
        userCallLabel: formatCallLabel(call, effectiveCard),
        trueCallLabel: formatCallLabel(inc.trueFoul, inc.trueCard),
        verdict: evalRes.verdict,
        usedVar: sim.varUsedForCurrent,
        note: evalRes.note,
      });

      if (!sim.keeperEncroachedPending) {
        sim.liveBanner =
          evalRes.verdict === 'spot-on'
            ? `SPOT-ON CALL! (${formatCallLabel(call, effectiveCard)})`
            : evalRes.verdict === 'acceptable'
            ? `SOLID CALL (${formatCallLabel(call, effectiveCard)})`
            : `ASSESSOR NOTE: ${evalRes.verdict.toUpperCase()}`;
        sim.liveSubtext = evalRes.note;
      }

      sim.activeIncident = null;
      sim.incidentAnimTime = 0;
      sim.impactSprayFired = false;
      sim.whistlePaused = false;
      sim.varOpen = false;
      sim.varWalkingToBooth = false;
      sim.varUsedForCurrent = false;
      sim.pendingStoppageSec += 12;

      if (mode === 'var-gauntlet') {
        sim.gauntletIndex += 1;
        if (sim.gauntletIndex >= sim.gauntletTotal) {
          finishMatch();
        } else {
          sim.nextIncidentTimer = 1.4;
        }
      } else {
        sim.nextIncidentTimer =
          mode === 'derby' ? 4.8 + Math.random() * 2.5 : 5.6 + Math.random() * 3.0;
      }
    };

    const spawnIncident = () => {
      const minute =
        mode === 'var-gauntlet'
          ? 12 + sim.gauntletIndex * 8
          : Math.min(94, Math.max(1, Math.round(sim.matchMinute)));
      const inc = generateFlashpointIncident({
        id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        minute,
        mode,
        players,
        refX: sim.refX,
        refY: sim.refY,
        half: sim.half,
        homeHeat: sim.homeHeat,
        awayHeat: sim.awayHeat,
      });
      sim.activeIncident = inc;
      sim.incidentAnimTime = 0;
      sim.impactSprayFired = false;
      sim.incidentWindowLeft = diffSpec.decisionWindowSec;
      sim.ballX = inc.x;
      sim.ballY = inc.y;
      sim.ballTargetX = inc.x;
      sim.ballTargetY = inc.y;
      sim.varUsedForCurrent = false;
      sim.liveBanner = inc.title;
      sim.liveSubtext = inc.subtitle;

      // Linesman Flag + Headset Radio Alert
      const northDist = Math.abs(inc.y - 0);
      const southDist = Math.abs(inc.y - 68);
      sim.linesmanFlagSide = northDist < southDist ? 'north' : 'south';
      sim.linesmanFlagTimer = 4.2;
      const arLabel = sim.linesmanFlagSide === 'north' ? 'AR1' : 'AR2';

      if (inc.category === 'offside') {
        sim.headsetAlert = `${arLabel} HEADSET: Flag up! Check #${inc.offenderNumber} offside line!`;
      } else if (inc.category === 'handball') {
        sim.headsetAlert = `${arLabel} HEADSET: Ball struck arm area of ${inc.offenderName}!`;
      } else if (inc.category === 'penalty-box' || inc.category === 'simulation') {
        sim.headsetAlert = `${arLabel} HEADSET: Box challenge — check foot contact or dive!`;
      } else {
        sim.headsetAlert = `${arLabel} HEADSET: Severity ${inc.evidence.contactSeverity}/100 — watch studs!`;
      }
      sim.headsetTimer = 4.5;
      refereeAudio.playHeadsetChime(soundRef.current);

      if (mode === 'var-gauntlet') {
        sim.whistlePaused = true;
        sim.whistleBlowTimer = 0.7;
        refereeAudio.playShortWhistle(soundRef.current);
      }
    };

    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      sim.elapsed += dt;

      // Consume commands from Workspace HUD
      const cmd = commandRef.current;
      if (cmd && cmd.nonce !== sim.lastCommandNonce) {
        sim.lastCommandNonce = cmd.nonce;
        if (cmd.type === 'whistle') {
          sim.whistleBlowTimer = 0.75;
          if (sim.activeIncident && !sim.whistlePaused) {
            sim.whistlePaused = true;
            sim.advantageActive = false;
            sim.advantageIncident = null;
            refereeAudio.playSharpFoulWhistle(soundRef.current);
            sim.pendingStoppageSec += 8;
          } else if (!sim.activeIncident && !sim.halftimePaused) {
            refereeAudio.playShortWhistle(soundRef.current);
          }
        } else if (cmd.type === 'advantage') {
          sim.advantageArmTimer = 1.4;
          if (sim.activeIncident && !sim.whistlePaused) {
            const inc = sim.activeIncident;
            const advTeam = inc.teamAtFault === 'home' ? 'away' : 'home';
            if (inc.inPenaltyBox || inc.trueCard === 'red' || inc.category === 'offside') {
              resolveActiveIncident('advantage', 'none');
            } else {
              sim.advantageActive = true;
              sim.advantageTeam = advTeam;
              sim.advantageSecondsLeft = 3.2;
              sim.advantageIncident = inc;
              sim.activeIncident = null;
              sim.incidentAnimTime = 0;
              sim.liveBanner = `ADVANTAGE PLAYED — ${advTeam.toUpperCase()}!`;
              sim.liveSubtext = 'Watching attacking flow for 3 seconds...';
            }
          }
        } else if (cmd.type === 'decide' && cmd.call) {
          if (sim.activeIncident) {
            resolveActiveIncident(cmd.call, cmd.card ?? 'none');
          }
        } else if (cmd.type === 'open-var') {
          if (sim.activeIncident && !sim.varOpen && !sim.varWalkingToBooth) {
            sim.whistlePaused = true;
            sim.whistleBlowTimer = 0.45;
            sim.tvSignalTimer = 0.85;
            sim.varWalkingToBooth = true;
            sim.varWalkTimer = 0.85;
            sim.liveBanner = 'VAR SIGNAL — JOGGING TO PITCHSIDE MONITOR';
            sim.liveSubtext = 'Tracing TV review gesture on touchline...';
            refereeAudio.playShortWhistle(soundRef.current);
          }
        } else if (cmd.type === 'close-var') {
          sim.varOpen = false;
        } else if (cmd.type === 'toggle-auto-track') {
          sim.autoTrackRef = !sim.autoTrackRef;
          pointerTarget = null;
        } else if (cmd.type === 'spray-foam') {
          if (sim.freeKickWallPending && !sim.sprayApplied) {
            sim.sprayApplied = true;
            sim.sprayCanAnimTimer = 1.1;
            const swx = pitchToWorldX(sim.freeKickSpot.x);
            const swz = pitchToWorldZ(sim.freeKickSpot.y);
            const wwx = swx + sim.freeKickSpot.dir * 9.15;
            vanishingFoam.placeFreeKickFoam(swx, swz, wwx, swz, 0);
            refereeAudio.playSprayFoam(soundRef.current);
            sim.credibility = Math.min(100, sim.credibility + 3);
            sim.crowdRespect = Math.min(100, sim.crowdRespect + 2);
            sim.liveBanner = 'VANISHING FOAM APPLIED · 9.15m WALL SET!';
            sim.liveSubtext = '+3% Credibility — Defenders held back cleanly behind the foam line.';
            sim.freeKickWallTimer = 2.0;
          }
        } else if (cmd.type === 'calm-captain') {
          if (sim.swarmActive && sim.swarmTeam) {
            if (sim.swarmTeam === 'home') sim.homeHeat = Math.max(5, sim.homeHeat - 14);
            else sim.awayHeat = Math.max(5, sim.awayHeat - 14);
            sim.credibility = Math.min(100, sim.credibility + 3);
            sim.advantageArmTimer = 1.0;
            sim.swarmActive = false;
            sim.swarmPlayerIds = [];
            sim.liveBanner = 'CAPTAIN BRIEFED — TEMPERS COOLED!';
            sim.liveSubtext = 'Team heat reduced by 14% without flashing extra cards.';
          }
        } else if (cmd.type === 'book-dissent') {
          if (sim.swarmActive) {
            sim.cardRaiseTimer = 1.6;
            sim.cardRaiseType = 'yellow';
            sim.yellowsIssued += 1;
            sim.credibility = Math.min(100, sim.credibility + 4);
            refereeAudio.playCardSnap(soundRef.current, false);
            sim.swarmActive = false;
            sim.swarmPlayerIds = [];
            sim.liveBanner = 'YELLOW CARD FOR DISSENT!';
            sim.liveSubtext = 'Players scatter immediately — authority asserted!';
          }
        } else if (cmd.type === 'summon-physio') {
          if (sim.injuredPlayerId) {
            sim.physioSprintTimer = 3.2;
            sim.pendingStoppageSec += 16;
            sim.crowdRespect = Math.min(100, sim.crowdRespect + 2);
            sim.credibility = Math.min(100, sim.credibility + 2);
            sim.liveBanner = `MEDICAL PHYSIO ON PITCH (${sim.injuredPlayerName ?? 'Player'})`;
            sim.liveSubtext = '+16s stoppage added — medical team treating injury.';
            sim.injuredPlayerId = null;
            sim.injuredPlayerName = null;
            sim.injuredTimer = 0;
          }
        } else if (cmd.type === 'retake-penalty') {
          if (sim.keeperEncroachedPending) {
            sim.keeperEncroachedPending = false;
            sim.keeperEncroachTimer = 0;
            sim.whistleBlowTimer = 0.7;
            refereeAudio.playSharpFoulWhistle(soundRef.current);
            sim.decisionsCorrect += 1;
            sim.decisionsTotal += 1;
            sim.credibility = Math.min(100, sim.credibility + 5);
            sim.crowdRespect = Math.min(100, sim.crowdRespect + 4);
            sim.liveBanner = 'KEEPER ENCROACHED — PENALTY RETAKEN!';
            sim.liveSubtext = '+5% Credibility for spotting early keeper step-off!';
            const gx = sim.ballX >= 52.5 ? 105 : 0;
            const sx = sim.ballX >= 52.5 ? 94 : 11;
            triggerPenaltyKickSequence(sim.shootoutTurnTeam, sx, gx);
          }
        } else if (cmd.type === 'resume-second-half') {
          if (sim.halftimePaused) {
            sim.halftimePaused = false;
            sim.half = 2;
            sim.matchMinute = 45;
            sim.pendingStoppageSec = 0;
            sim.addedTimeMin = 0;
            sim.whistleBlowTimer = 0.8;
            refereeAudio.playShortWhistle(soundRef.current);
            sim.liveBanner = 'Second Half Underway!';
            sim.liveSubtext = 'Teams have switched attacking ends.';
          }
        }
      }

      if (sim.whistleBlowTimer > 0) sim.whistleBlowTimer = Math.max(0, sim.whistleBlowTimer - dt);
      if (sim.advantageArmTimer > 0) sim.advantageArmTimer = Math.max(0, sim.advantageArmTimer - dt);
      if (sim.sprayCanAnimTimer > 0) sim.sprayCanAnimTimer = Math.max(0, sim.sprayCanAnimTimer - dt);
      if (sim.tvSignalTimer > 0) sim.tvSignalTimer = Math.max(0, sim.tvSignalTimer - dt);
      if (sim.manualLookHoldTimer > 0) sim.manualLookHoldTimer = Math.max(0, sim.manualLookHoldTimer - dt);
      if (sim.linesmanFlagTimer > 0) {
        sim.linesmanFlagTimer -= dt;
        if (sim.linesmanFlagTimer <= 0) sim.linesmanFlagSide = null;
      }
      if (sim.headsetTimer > 0) {
        sim.headsetTimer -= dt;
        if (sim.headsetTimer <= 0) sim.headsetAlert = null;
      }
      if (sim.goalLineTimer > 0) {
        sim.goalLineTimer -= dt;
        if (sim.goalLineTimer <= 0) {
          sim.goalLineAlert = null;
          fpsHands.watchScreenMat.emissive.setHex(0x0284c7);
        }
      }
      if (sim.freeKickWallTimer > 0) {
        sim.freeKickWallTimer -= dt;
        if (sim.freeKickWallTimer <= 0) {
          sim.freeKickWallPending = false;
          sim.wallPlayerIds = [];
        }
      }
      if (sim.swarmTimer > 0) {
        sim.swarmTimer -= dt;
        if (sim.swarmTimer <= 0) {
          sim.swarmActive = false;
          sim.swarmPlayerIds = [];
        }
      }
      if (sim.injuredTimer > 0) {
        sim.injuredTimer -= dt;
        if (sim.injuredTimer <= 0) {
          sim.injuredPlayerId = null;
          sim.injuredPlayerName = null;
        }
      }
      if (sim.physioSprintTimer > 0) sim.physioSprintTimer = Math.max(0, sim.physioSprintTimer - dt);
      if (sim.keeperEncroachTimer > 0) {
        sim.keeperEncroachTimer -= dt;
        if (sim.keeperEncroachTimer <= 0) sim.keeperEncroachedPending = false;
      }

      // VAR Booth Walk-Up Transition
      if (sim.varWalkingToBooth) {
        sim.varWalkTimer -= dt;
        sim.refX = THREE.MathUtils.damp(sim.refX, 52.5, 6, dt);
        sim.refY = THREE.MathUtils.damp(sim.refY, 66.2, 6, dt);
        sim.refYaw = Math.atan2(0, 1); // Face south toward touchline booth
        if (sim.varWalkTimer <= 0 && sim.activeIncident) {
          sim.varWalkingToBooth = false;
          sim.varOpen = true;
          sim.varUsedForCurrent = true;
          sim.pendingStoppageSec += 14;
          refereeAudio.playVarBeep(soundRef.current);
          onOpenVarRef.current(sim.activeIncident);
        }
      }

      turfSpray.update(dt);
      vanishingFoam.update(dt);

      let rSpeed = 0;
      if (!sim.finished && !sim.halftimePaused && !sim.varOpen && !sim.varWalkingToBooth) {
        // Sudden-Death Penalty Shootout (Cup Final tiebreaker!)
        if (sim.shootoutActive) {
          sim.shootoutKickTimer -= dt;
          if (!sim.penaltyKickAnim && sim.shootoutKickTimer <= 0) {
            if (sim.shootoutRound > 5 && sim.shootoutHome !== sim.shootoutAway) {
              finishMatch();
            } else {
              const turn = sim.shootoutTurnTeam;
              triggerPenaltyKickSequence(turn, 94, 105);
              sim.liveBanner = `PENALTY SHOOTOUT · ROUND ${sim.shootoutRound} (${turn.toUpperCase()})`;
              sim.liveSubtext = `Shootout: HOME ${sim.shootoutHome} – ${sim.shootoutAway} AWAY`;
              if (turn === 'home') {
                sim.shootoutTurnTeam = 'away';
              } else {
                sim.shootoutTurnTeam = 'home';
                sim.shootoutRound += 1;
              }
              sim.shootoutKickTimer = 3.2;
            }
          }
        } else if (!sim.whistlePaused && mode !== 'var-gauntlet') {
          const minPerSec = mode === 'cup-final' ? 0.44 : 0.52;
          sim.matchClockSec += dt;
          sim.matchMinute += dt * minPerSec * diffSpec.tempoMul;
          sim.addedTimeMin = Math.min(5, Math.max(1, Math.round(sim.pendingStoppageSec / 18)));

          // Periodic Goal-Line Technology Watch Check
          sim.nextGoalLineCheckTimer -= dt;
          if (sim.nextGoalLineCheckTimer <= 0 && !sim.activeIncident) {
            sim.nextGoalLineCheckTimer = 18 + Math.random() * 14;
            const isGoal = Math.random() < 0.48;
            const marginMm = isGoal ? Math.round(3 + Math.random() * 18) : -Math.round(4 + Math.random() * 16);
            sim.goalLineAlert = { verdict: isGoal ? 'GOAL' : 'NO GOAL', marginMm };
            sim.goalLineTimer = 4.2;
            fpsHands.watchScreenMat.emissive.setHex(isGoal ? 0x10b981 : 0xf59e0b);
            refereeAudio.playGoalLineWatch(soundRef.current, isGoal);
            if (isGoal) {
              if (Math.random() < 0.5) sim.homeScore += 1;
              else sim.awayScore += 1;
              refereeAudio.playCrowdReaction(soundRef.current, 'cheer');
            }
            sim.liveBanner = `WATCH ALERT: GOAL-LINE ${isGoal ? 'GOAL!' : 'NO GOAL'} (${marginMm > 0 ? '+' : ''}${marginMm}mm)`;
            sim.liveSubtext = isGoal
              ? 'Hawk-Eye smartwatch confirms full ball crossed line!'
              : 'Smartwatch shows ball did not fully cross goal line — play on!';
          }

          if (sim.half === 1 && sim.matchMinute >= 45 + sim.addedTimeMin) {
            sim.halftimePaused = true;
            sim.activeIncident = null;
            refereeAudio.playHalfTimeWhistle(soundRef.current);
            onHalfTimeRef.current(sim.addedTimeMin);
          } else if (sim.half === 2 && sim.matchMinute >= 90 + sim.addedTimeMin) {
            if (mode === 'cup-final' && sim.homeScore === sim.awayScore) {
              sim.shootoutActive = true;
              sim.activeIncident = null;
              sim.shootoutKickTimer = 1.4;
              sim.refX = 82;
              sim.refY = 34;
              sim.liveBanner = 'LEVEL AT 90+ — CUP FINAL PENALTY SHOOTOUT!';
              sim.liveSubtext = 'Watch the goalkeeper on the line for every spot kick!';
              refereeAudio.playFullTimeWhistle(soundRef.current);
            } else {
              finishMatch();
            }
          }
        }

        if (sim.advantageActive && sim.advantageIncident) {
          sim.advantageSecondsLeft -= dt;
          if (sim.advantageSecondsLeft <= 0) {
            const advSuccess = Math.random() < 0.72;
            const inc = sim.advantageIncident;
            sim.advantageActive = false;
            sim.advantageIncident = null;
            sim.activeIncident = inc;
            sim.incidentAnimTime = 0.9;
            if (advSuccess) {
              resolveActiveIncident('advantage', 'none');
            } else {
              sim.whistleBlowTimer = 0.85;
              refereeAudio.playSharpFoulWhistle(soundRef.current);
              sim.whistlePaused = true;
              sim.liveBanner = 'NO ADVANTAGE — PULLED BACK FOR FOUL!';
              sim.liveSubtext = 'Confirm Free Kick & any card sanction.';
            }
          }
        }

        // 3D Penalty Kick Flight Animation
        if (sim.penaltyKickAnim) {
          sim.penaltyKickAnim.timer -= dt;
          const u = 1 - Math.max(0, sim.penaltyKickAnim.timer) / 1.75;
          const spotX = sim.penaltyKickAnim.goalX > 52.5 ? 94 : 11;
          const endX = sim.penaltyKickAnim.scored
            ? sim.penaltyKickAnim.goalX
            : sim.penaltyKickAnim.goalX > 52.5
            ? 103
            : 2;
          sim.ballX = spotX + (endX - spotX) * Math.min(1, u * 1.4);
          sim.ballY = 34 + (sim.penaltyKickAnim.scored ? 2.1 : -2.6) * Math.min(1, u * 1.4);
          sim.ballZ = BALL_RADIUS + Math.sin(Math.min(1, u * 1.4) * Math.PI) * 1.65;
          if (sim.penaltyKickAnim.timer <= 0) {
            sim.penaltyKickAnim = null;
            sim.ballZ = BALL_RADIUS;
          }
        }

        if (
          !sim.shootoutActive &&
          !sim.activeIncident &&
          !sim.advantageActive &&
          !sim.whistlePaused &&
          !sim.penaltyKickAnim
        ) {
          sim.nextIncidentTimer -= dt;
          if (sim.nextIncidentTimer <= 0) {
            spawnIncident();
          }
        }

        if (sim.activeIncident) {
          if (!sim.whistlePaused || sim.incidentAnimTime < 1.15) {
            sim.incidentAnimTime = Math.min(2.6, sim.incidentAnimTime + dt);
          }

          if (!sim.whistlePaused) {
            sim.incidentWindowLeft -= dt;
            if (sim.incidentWindowLeft <= 0) {
              resolveActiveIncident('play-on', 'none');
            }
          }
        }

        // Ball & 22 Player Motion
        if (sim.activeIncident) {
          const inc = sim.activeIncident;
          const tImpact = THREE.MathUtils.clamp((sim.incidentAnimTime - 0.44) / 0.72, -0.75, 1.0);
          const atkRight = inc.victimAttacksRight ?? inc.x >= 52.5;
          const dir = atkRight ? 1 : -1;

          if (tImpact >= 0 && !sim.impactSprayFired) {
            sim.impactSprayFired = true;
            if (
              inc.category === 'tackle' ||
              inc.category === 'penalty-box' ||
              inc.category === 'simulation'
            ) {
              turfSpray.trigger(
                pitchToWorldX(inc.x),
                pitchToWorldZ(inc.y),
                dir,
                0.2,
                inc.evidence.contactSeverity >= 80 ? 1.3 : 1.0
              );
            }
          }

          const prevBX = sim.ballX;
          const prevBY = sim.ballY;

          if (inc.category === 'handball') {
            if (tImpact < 0) {
              const u = (tImpact + 0.75) / 0.75;
              sim.ballX = inc.x - dir * 5.2 * (1 - u) + dir * 0.35 * u;
              sim.ballY = inc.y - 0.5 * (1 - u) + (inc.evidence.handballUnnaturalArm ? 0.5 * u : 0);
              sim.ballZ = BALL_RADIUS + Math.sin(u * Math.PI * 0.65) * 1.25;
            } else {
              const u = Math.min(1, tImpact);
              sim.ballX = inc.x + dir * 0.35 - dir * u * 2.8;
              sim.ballY = inc.y + (inc.evidence.handballUnnaturalArm ? 0.5 + u * 1.8 : -u * 1.2);
              sim.ballZ = Math.max(BALL_RADIUS, 1.38 * (1 - u * 0.85));
            }
          } else if (inc.category === 'offside') {
            const u = Math.min(1, Math.max(0, (sim.incidentAnimTime - 0.15) / 0.85));
            sim.ballX = inc.x - dir * 10 * (1 - u) + dir * u * 3.8;
            sim.ballY = inc.y + 3 * (1 - u);
            sim.ballZ = BALL_RADIUS + Math.sin(u * Math.PI) * 0.8;
          } else {
            if (tImpact < 0) {
              sim.ballX = inc.x + tImpact * 3.8 * dir;
              sim.ballY = inc.y;
              sim.ballZ = BALL_RADIUS;
            } else {
              const rainSkid = resolvedWeather === 'rain' ? 1.35 : 1.0;
              sim.ballX =
                inc.x +
                (inc.evidence.ballTouchedFirst ? 4.4 : 1.4) * dir * Math.min(1, tImpact) * rainSkid;
              sim.ballY = inc.y - 0.6 * Math.min(1, tImpact);
              sim.ballZ = BALL_RADIUS;
            }
          }

          const bdx = sim.ballX - prevBX;
          const bdy = sim.ballY - prevBY;
          const distB = Math.hypot(bdx, bdy);
          if (distB > 0.001) {
            _rollAxis.set(-bdy, 0, bdx).normalize();
            _rollQuat.setFromAxisAngle(_rollAxis, distB / BALL_RADIUS);
            ballMesh.quaternion.premultiply(_rollQuat);
          }

          for (const p of players) {
            if (p.redCarded) continue;
            let tx = p.x;
            let ty = p.y;
            if (p.id === inc.offenderId) {
              const skidMul = resolvedWeather === 'rain' ? 1.35 : 1.0;
              if (inc.category === 'simulation') {
                const approach = Math.min(0, tImpact);
                tx = inc.x - dir * 1.15 - approach * 2.4 * dir;
                ty = inc.y - 0.85 - approach * 1.6;
              } else if (inc.category === 'tactical-foul') {
                tx = inc.x - dir * 0.85 + (tImpact < 0 ? tImpact * 3.8 * dir : 0.15 * dir);
                ty = inc.y + 0.22;
              } else if (inc.category === 'handball') {
                tx = inc.x + dir * 0.4;
                ty = inc.y;
              } else if (inc.category === 'offside') {
                tx = inc.x + tImpact * 3.6 * dir;
                ty = inc.y;
              } else {
                const approach = Math.min(0, tImpact);
                tx =
                  inc.x -
                  approach * 4.0 * dir +
                  (tImpact > 0 ? Math.min(1.0, tImpact) * 1.25 * dir * skidMul : 0);
                ty = inc.y - approach * 2.2;
              }
            } else if (p.id === inc.victimId) {
              if (inc.category === 'offside') {
                tx = inc.x - dir * 1.4;
                ty = inc.y + 2.4;
              } else if (inc.category === 'handball') {
                tx = inc.x - dir * 3.2;
                ty = inc.y - 0.5;
              } else if (inc.category === 'simulation') {
                tx = inc.x + (tImpact < 0 ? tImpact * 4.2 * dir : Math.min(1.7, tImpact * 1.7) * dir);
                ty = inc.y;
              } else {
                tx = inc.x + (tImpact < 0 ? tImpact * 4.2 * dir : Math.min(1.3, tImpact * 1.3) * dir);
                ty = inc.y;
              }
            } else {
              const d = Math.hypot(inc.x - p.x, inc.y - p.y);
              if (d < 20 && p.role !== 'gk') {
                const pull = Math.min(1, dt * 1.6);
                tx = p.x + (inc.x - p.x) * 0.25 * pull;
                ty = p.y + (inc.y - p.y) * 0.25 * pull;
              }
            }
            p.x += (Math.max(1.5, Math.min(103.5, tx)) - p.x) * Math.min(1, dt * 8.5);
            p.y += (Math.max(2, Math.min(66, ty)) - p.y) * Math.min(1, dt * 8.5);
          }
        } else if (!sim.whistlePaused && !sim.penaltyKickAnim) {
          sim.ballPassTimer -= dt;
          if (sim.ballPassTimer <= 0 && !sim.shootoutActive) {
            sim.ballPassTimer = 0.95 + Math.random() * 1.1;
            sim.ballTargetX = 14 + Math.random() * 77;
            sim.ballTargetY = 8 + Math.random() * 52;
          }
          const prevBX = sim.ballX;
          const prevBY = sim.ballY;
          if (!sim.shootoutActive) {
            sim.ballX += (sim.ballTargetX - sim.ballX) * Math.min(1, dt * 2.8);
            sim.ballY += (sim.ballTargetY - sim.ballY) * Math.min(1, dt * 2.8);
            sim.ballZ = BALL_RADIUS + Math.abs(Math.sin(sim.elapsed * 5.2)) * 0.14;
          }

          const bdx = sim.ballX - prevBX;
          const bdy = sim.ballY - prevBY;
          const distB = Math.hypot(bdx, bdy);
          if (distB > 0.001) {
            _rollAxis.set(-bdy, 0, bdx).normalize();
            _rollQuat.setFromAxisAngle(_rollAxis, distB / BALL_RADIUS);
            ballMesh.quaternion.premultiply(_rollQuat);
          }

          for (const p of players) {
            if (p.redCarded) continue;

            // Free-kick 3-man defensive wall formation
            const wallIdx = sim.freeKickWallPending ? sim.wallPlayerIds.indexOf(p.id) : -1;
            const swarmIdx = sim.swarmActive ? sim.swarmPlayerIds.indexOf(p.id) : -1;

            if (p.id === sim.injuredPlayerId) {
              p.x += (sim.injuredPos.x - p.x) * Math.min(1, dt * 5);
              p.y += (sim.injuredPos.y - p.y) * Math.min(1, dt * 5);
            } else if (swarmIdx !== -1) {
              // Angry players march right up to your Referee camera/position!
              const angle = sim.refYaw + (swarmIdx - 1) * 0.55;
              const targetX = Math.max(3, Math.min(102, sim.refX + Math.sin(angle) * 2.6));
              const targetY = Math.max(3, Math.min(65, sim.refY + Math.cos(angle) * 2.6));
              p.x += (targetX - p.x) * Math.min(1, dt * 5.5);
              p.y += (targetY - p.y) * Math.min(1, dt * 5.5);
            } else if (wallIdx !== -1) {
              const distFromSpot = sim.sprayApplied ? 9.15 : 7.2;
              const wx = sim.freeKickSpot.x + sim.freeKickSpot.dir * distFromSpot;
              const wy = sim.freeKickSpot.y + (wallIdx - 1) * 1.1;
              p.x += (Math.max(2, Math.min(103, wx)) - p.x) * Math.min(1, dt * 5.5);
              p.y += (Math.max(3, Math.min(65, wy)) - p.y) * Math.min(1, dt * 5.5);
            } else {
              const baseX = sim.half === 1 ? p.homeX : 105 - p.homeX;
              const shiftX = (sim.ballX - 52.5) * (p.role === 'gk' ? 0.08 : 0.42);
              const shiftY = (sim.ballY - 34) * (p.role === 'gk' ? 0.14 : 0.34);
              const jitterX = Math.sin(sim.elapsed * 2.1 + p.number) * 1.8;
              const jitterY = Math.cos(sim.elapsed * 1.9 + p.number * 1.3) * 1.8;

              const tx = Math.max(2.5, Math.min(102.5, baseX + shiftX + jitterX));
              const ty = Math.max(3, Math.min(65, p.homeY + shiftY + jitterY));
              p.x += (tx - p.x) * Math.min(1, dt * 2.4);
              p.y += (ty - p.y) * Math.min(1, dt * 2.4);
            }
          }
        }

        // Center Referee Movement
        const prevRX = sim.refX;
        const prevRY = sim.refY;
        const camMode = cameraModeRef.current;

        if (keys.q) {
          sim.refYaw += 2.2 * dt;
          sim.manualLookHoldTimer = 2.0;
        }
        if (keys.e) {
          sim.refYaw -= 2.2 * dt;
          sim.manualLookHoldTimer = 2.0;
        }

        let moveFwd = 0;
        let moveRight = 0;
        if (keys.w) moveFwd += 1;
        if (keys.s) moveFwd -= 1;
        if (keys.d) moveRight += 1;
        if (keys.a) moveRight -= 1;

        if (moveFwd !== 0 || moveRight !== 0) {
          sim.autoTrackRef = false;
          pointerTarget = null;
          const speed = keys.shift && sim.refStamina > 6 ? 16.0 : 10.8;

          let mx = 0;
          let my = 0;
          if (camMode === 'pov') {
            mx = Math.sin(sim.refYaw) * moveFwd - Math.cos(sim.refYaw) * moveRight;
            my = Math.cos(sim.refYaw) * moveFwd + Math.sin(sim.refYaw) * moveRight;
          } else {
            mx = moveRight;
            my = -moveFwd;
          }
          const len = Math.hypot(mx, my) || 1;
          sim.refX = Math.max(2, Math.min(103, sim.refX + (mx / len) * speed * dt));
          sim.refY = Math.max(2, Math.min(66, sim.refY + (my / len) * speed * dt));
          if (keys.shift) sim.refStamina = Math.max(0, sim.refStamina - 15 * dt);
          else sim.refStamina = Math.min(100, sim.refStamina + 6 * dt);
        } else if (pointerTarget) {
          const dx = pointerTarget.x - sim.refX;
          const dy = pointerTarget.y - sim.refY;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.8) {
            pointerTarget = null;
          } else {
            const speed = dist > 10 ? 14.5 : 10.2;
            sim.refX += (dx / dist) * speed * dt;
            sim.refY += (dy / dist) * speed * dt;
          }
          sim.refStamina = Math.min(100, sim.refStamina + 4 * dt);
        } else if (sim.autoTrackRef) {
          const focusPX = sim.activeIncident ? sim.activeIncident.x : sim.ballX;
          const focusPY = sim.activeIncident ? sim.activeIncident.y : sim.ballY;
          const targetX = Math.max(6, Math.min(99, focusPX - 7.0));
          const targetY = Math.max(6, Math.min(62, focusPY + (focusPY > 34 ? -7.5 : 7.5)));
          sim.refX += (targetX - sim.refX) * Math.min(1, dt * 2.6);
          sim.refY += (targetY - sim.refY) * Math.min(1, dt * 2.6);
          sim.refStamina = Math.min(100, sim.refStamina + 9 * dt);
        } else {
          sim.refStamina = Math.min(100, sim.refStamina + 11 * dt);
        }

        const rvx = sim.refX - prevRX;
        const rvy = sim.refY - prevRY;
        rSpeed = Math.hypot(rvx, rvy) / dt;
        if (rSpeed > 0.35) {
          sim.headBobPhase += dt * (rSpeed > 12 ? 13.5 : 9.5);
        }

        if (camMode === 'pov') {
          if (povLookAssistRef.current && sim.manualLookHoldTimer <= 0 && !isDraggingLook) {
            const lookPX = sim.activeIncident ? sim.activeIncident.x : sim.ballX;
            const lookPY = sim.activeIncident ? sim.activeIncident.y : sim.ballY;
            const desiredYaw = Math.atan2(lookPX - sim.refX, lookPY - sim.refY);
            const yDiff = Math.atan2(
              Math.sin(desiredYaw - sim.refYaw),
              Math.cos(desiredYaw - sim.refYaw)
            );
            sim.refYaw += yDiff * Math.min(1, dt * 4.2);
            sim.refLookPitch = THREE.MathUtils.damp(sim.refLookPitch, -0.09, 4.5, dt);
          }
        } else {
          const targetRefYaw =
            rSpeed > 0.6
              ? Math.atan2(rvx, rvy)
              : Math.atan2(sim.ballX - sim.refX, sim.ballY - sim.refY);
          const yawDiff = Math.atan2(
            Math.sin(targetRefYaw - sim.refYaw),
            Math.cos(targetRefYaw - sim.refYaw)
          );
          sim.refYaw += yawDiff * Math.min(1, dt * 8);
        }

        // Animate 3rd-Person Referee Rig
        const rStride = sim.whistlePaused ? 0 : Math.min(0.65, rSpeed * 0.055);
        refRig.leftLeg.rotation.x = Math.sin(sim.elapsed * 11) * rStride;
        refRig.rightLeg.rotation.x = -Math.sin(sim.elapsed * 11) * rStride;
        refRig.leftKnee.rotation.x = Math.max(0, -Math.cos(sim.elapsed * 11)) * rStride;
        refRig.rightKnee.rotation.x = Math.max(0, Math.cos(sim.elapsed * 11)) * rStride;
        refRig.leftArm.rotation.x = -Math.sin(sim.elapsed * 11) * rStride * 0.8;

        if (sim.cardRaiseTimer > 0) {
          sim.cardRaiseTimer -= dt;
          refRig.rightArm.rotation.x = THREE.MathUtils.damp(
            refRig.rightArm.rotation.x,
            -Math.PI * 0.88,
            12,
            dt
          );
          if (refRig.cardMesh && refRig.cardMat) {
            refRig.cardMesh.visible = true;
            const cHex = sim.cardRaiseType === 'red' ? 0xe11d48 : 0xfacc15;
            refRig.cardMat.color.setHex(cHex);
            refRig.cardMat.emissive.setHex(cHex);
          }
        } else {
          refRig.rightArm.rotation.x = THREE.MathUtils.damp(
            refRig.rightArm.rotation.x,
            Math.sin(sim.elapsed * 11) * rStride * 0.8,
            10,
            dt
          );
          if (refRig.cardMesh) refRig.cardMesh.visible = false;
        }
      } else {
        if (sim.cardRaiseTimer > 0) sim.cardRaiseTimer = Math.max(0, sim.cardRaiseTimer - dt);
      }

      // Sync 3D Scene Transforms from Simulation State
      const bwx = pitchToWorldX(sim.ballX);
      const bwz = pitchToWorldZ(sim.ballY);
      ballMesh.position.set(bwx, sim.ballZ, bwz);
      ballShadow.position.set(bwx, 0.03, bwz);

      const rwx = pitchToWorldX(sim.refX);
      const rwz = pitchToWorldZ(sim.refY);
      const isPov = cameraModeRef.current === 'pov';
      refRig.root.visible = !isPov;
      refSightWedge.visible = !isPov;
      fpsHands.root.visible = isPov;

      refRig.root.position.set(rwx, 0, rwz);
      refRig.root.rotation.y = sim.refYaw;
      refSightWedge.position.set(rwx, 0.04, rwz);
      refSightWedge.rotation.z = -Math.atan2(bwz - rwz, bwx - rwx);

      // Update Rain Particles & Derby Crowd Flares
      rainSystem.update(dt, rwx, rwz, resolvedWeather === 'rain');
      for (const fl of stadium.flareMeshes) {
        const showFlare = resolvedWeather === 'fog' || mode === 'derby';
        fl.mesh.visible = showFlare;
        if (showFlare) {
          fl.mat.opacity = 0.16 + Math.sin(sim.elapsed * 3.5 + fl.phase) * 0.08;
          fl.mesh.rotation.y += dt * 0.8;
        }
      }

      // Animate Touchline Checkered-Flag Linesmen
      const lX = THREE.MathUtils.clamp(bwx * 0.8, -42, 42);
      stadium.linesmanNorth.root.position.x = THREE.MathUtils.damp(
        stadium.linesmanNorth.root.position.x,
        lX,
        3.5,
        dt
      );
      stadium.linesmanSouth.root.position.x = THREE.MathUtils.damp(
        stadium.linesmanSouth.root.position.x,
        lX,
        3.5,
        dt
      );
      stadium.linesmanNorth.rightArm.rotation.x =
        sim.linesmanFlagSide === 'north' ? -2.85 : Math.sin(sim.elapsed * 6) * 0.2;
      stadium.linesmanSouth.rightArm.rotation.x =
        sim.linesmanFlagSide === 'south' ? -2.85 : Math.cos(sim.elapsed * 6) * 0.2;

      // Animate Medical Physio Sprinter
      if (sim.physioSprintTimer > 0) {
        const ptx = pitchToWorldX(sim.injuredPos.x) + 1.2;
        const ptz = pitchToWorldZ(sim.injuredPos.y);
        stadium.physioRig.root.position.x = THREE.MathUtils.damp(
          stadium.physioRig.root.position.x,
          ptx,
          4.5,
          dt
        );
        stadium.physioRig.root.position.z = THREE.MathUtils.damp(
          stadium.physioRig.root.position.z,
          ptz,
          4.5,
          dt
        );
        applySoccerPose(stadium.physioRig, {
          kind: 'run',
          tImpact: 0,
          strideSpeed: 10,
          elapsed: sim.elapsed,
          seed: 3,
        });
      } else {
        stadium.physioRig.root.position.x = THREE.MathUtils.damp(
          stadium.physioRig.root.position.x,
          -7,
          3.2,
          dt
        );
        stadium.physioRig.root.position.z = THREE.MathUtils.damp(
          stadium.physioRig.root.position.z,
          37.1,
          3.2,
          dt
        );
        applySoccerPose(stadium.physioRig, {
          kind: 'run',
          tImpact: 0,
          strideSpeed: 0,
          elapsed: sim.elapsed,
          seed: 3,
        });
      }

      // Animate First-Person Referee Hands (Whistle, TV-VAR Gesture, Vanishing Spray, Cards, Advantage)
      if (isPov) {
        const swayY = rSpeed > 0.4 ? Math.sin(sim.headBobPhase * 2) * 0.014 : Math.sin(sim.elapsed * 2) * 0.004;
        const swayX = rSpeed > 0.4 ? Math.cos(sim.headBobPhase) * 0.012 : 0;

        // Left Arm
        if (sim.tvSignalTimer > 0) {
          // Trace TV rectangle for Pitchside VAR!
          const rectX = Math.sin(sim.tvSignalTimer * 14) * 0.07;
          fpsHands.leftArm.position.x = THREE.MathUtils.damp(fpsHands.leftArm.position.x, -0.09 + rectX, 14, dt);
          fpsHands.leftArm.position.y = THREE.MathUtils.damp(fpsHands.leftArm.position.y, -0.1, 14, dt);
          fpsHands.leftArm.position.z = THREE.MathUtils.damp(fpsHands.leftArm.position.z, -0.4, 14, dt);
          fpsHands.whistleRing.visible = false;
        } else if (sim.whistleBlowTimer > 0) {
          fpsHands.leftArm.position.x = THREE.MathUtils.damp(fpsHands.leftArm.position.x, -0.05, 16, dt);
          fpsHands.leftArm.position.y = THREE.MathUtils.damp(fpsHands.leftArm.position.y, -0.09, 16, dt);
          fpsHands.leftArm.position.z = THREE.MathUtils.damp(fpsHands.leftArm.position.z, -0.18, 16, dt);
          fpsHands.leftArm.rotation.x = THREE.MathUtils.damp(fpsHands.leftArm.rotation.x, 0.12, 16, dt);
          fpsHands.whistleRing.visible = true;
          const wPulse = 1 + (0.75 - sim.whistleBlowTimer) * 3.5;
          fpsHands.whistleRing.scale.setScalar(wPulse);
          fpsHands.whistleRingMat.opacity = Math.max(0, sim.whistleBlowTimer * 0.9);
        } else if (sim.advantageArmTimer > 0) {
          fpsHands.leftArm.position.x = THREE.MathUtils.damp(fpsHands.leftArm.position.x, -0.2, 12, dt);
          fpsHands.leftArm.position.y = THREE.MathUtils.damp(fpsHands.leftArm.position.y, -0.13, 12, dt);
          fpsHands.leftArm.position.z = THREE.MathUtils.damp(fpsHands.leftArm.position.z, -0.45, 12, dt);
          fpsHands.leftArm.rotation.x = THREE.MathUtils.damp(fpsHands.leftArm.rotation.x, 0.25, 12, dt);
          fpsHands.whistleRing.visible = false;
        } else {
          fpsHands.leftArm.position.x = THREE.MathUtils.damp(fpsHands.leftArm.position.x, -0.27 + swayX, 10, dt);
          fpsHands.leftArm.position.y = THREE.MathUtils.damp(fpsHands.leftArm.position.y, -0.27 + swayY, 10, dt);
          fpsHands.leftArm.position.z = THREE.MathUtils.damp(fpsHands.leftArm.position.z, -0.34, 10, dt);
          fpsHands.leftArm.rotation.x = THREE.MathUtils.damp(fpsHands.leftArm.rotation.x, 0, 10, dt);
          fpsHands.whistleRing.visible = false;
        }

        // Right Arm
        const sel = selectedCardRef.current;
        const holdingPreview = sel === 'yellow' || sel === 'red';
        fpsHands.sprayCanGroup.visible = sim.sprayCanAnimTimer > 0;
        fpsHands.sprayMist.visible = sim.sprayCanAnimTimer > 0.25;

        if (sim.tvSignalTimer > 0) {
          const rectX = -Math.sin(sim.tvSignalTimer * 14) * 0.07;
          fpsHands.cardMesh.visible = false;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.09 + rectX, 14, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.1, 14, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.4, 14, dt);
        } else if (sim.sprayCanAnimTimer > 0) {
          fpsHands.cardMesh.visible = false;
          const sweep = Math.sin(sim.sprayCanAnimTimer * 12) * 0.1;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.06 + sweep, 14, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.22, 14, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.4, 14, dt);
          fpsHands.rightArm.rotation.x = THREE.MathUtils.damp(fpsHands.rightArm.rotation.x, -0.32, 14, dt);
        } else if (sim.cardRaiseTimer > 0) {
          const cHex = sim.cardRaiseType === 'red' ? 0xe11d48 : 0xfacc15;
          fpsHands.cardMat.color.setHex(cHex);
          fpsHands.cardMat.emissive.setHex(cHex);
          fpsHands.cardMesh.visible = true;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.08, 16, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.05, 16, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.38, 16, dt);
          fpsHands.rightArm.rotation.x = THREE.MathUtils.damp(fpsHands.rightArm.rotation.x, 0.32, 16, dt);
        } else if (sim.advantageArmTimer > 0) {
          fpsHands.cardMesh.visible = false;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.2, 12, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.13, 12, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.45, 12, dt);
          fpsHands.rightArm.rotation.x = THREE.MathUtils.damp(fpsHands.rightArm.rotation.x, 0.25, 12, dt);
        } else if (holdingPreview) {
          const cHex = sel === 'red' ? 0xe11d48 : 0xfacc15;
          fpsHands.cardMat.color.setHex(cHex);
          fpsHands.cardMat.emissive.setHex(cHex);
          fpsHands.cardMesh.visible = true;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.22 + swayX, 12, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.2 + swayY, 12, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.32, 12, dt);
          fpsHands.rightArm.rotation.x = THREE.MathUtils.damp(fpsHands.rightArm.rotation.x, 0.08, 12, dt);
        } else {
          fpsHands.cardMesh.visible = false;
          fpsHands.rightArm.position.x = THREE.MathUtils.damp(fpsHands.rightArm.position.x, 0.28 + swayX, 10, dt);
          fpsHands.rightArm.position.y = THREE.MathUtils.damp(fpsHands.rightArm.position.y, -0.28 - swayY, 10, dt);
          fpsHands.rightArm.position.z = THREE.MathUtils.damp(fpsHands.rightArm.position.z, -0.34, 10, dt);
          fpsHands.rightArm.rotation.x = THREE.MathUtils.damp(fpsHands.rightArm.rotation.x, 0, 10, dt);
        }
      }

      // Update 22 3D Player Rigs
      const activeInc = sim.activeIncident;
      const incPoses = activeInc ? resolveIncidentPoseKinds(activeInc) : null;
      const tIncImpact = activeInc
        ? THREE.MathUtils.clamp((sim.incidentAnimTime - 0.44) / 0.72, -0.75, 1.0)
        : 0;

      for (const p of players) {
        const entry = playerRigs.get(p.id);
        if (!entry) continue;
        entry.rig.root.visible = !p.redCarded;
        if (p.redCarded) continue;

        const wx = pitchToWorldX(p.x);
        const wz = pitchToWorldZ(p.y);
        const vx = (wx - entry.prevX) / dt;
        const vz = (wz - entry.prevZ) / dt;
        const speed = Math.hypot(vx, vz);
        entry.prevX = wx;
        entry.prevZ = wz;

        entry.rig.root.position.set(wx, 0, wz);

        let desiredYaw =
          speed > 0.45 ? Math.atan2(vx, vz) : Math.atan2(bwx - wx, bwz - wz);

        if (activeInc && incPoses) {
          const atkRight = activeInc.victimAttacksRight ?? activeInc.x >= 52.5;
          const dirWorld = atkRight ? Math.PI / 2 : -Math.PI / 2;

          if (p.id === activeInc.offenderId) {
            if (
              incPoses.offenderPose === 'slide-tackle' ||
              incPoses.offenderPose === 'two-foot-lunge'
            ) {
              desiredYaw =
                tIncImpact > 0.48
                  ? Math.atan2(rwx - wx, rwz - wz)
                  : dirWorld;
            } else if (incPoses.offenderPose === 'plead-innocent') {
              desiredYaw = Math.atan2(rwx - wx, rwz - wz);
            } else {
              desiredYaw = dirWorld;
            }
            applySoccerPose(entry.rig, {
              kind: incPoses.offenderPose,
              tImpact: tIncImpact,
              strideSpeed: speed,
              elapsed: sim.elapsed,
              seed: p.number,
            });
          } else if (p.id === activeInc.victimId) {
            desiredYaw =
              activeInc.category === 'handball' || activeInc.category === 'dissent'
                ? Math.atan2(rwx - wx, rwz - wz)
                : dirWorld;
            applySoccerPose(entry.rig, {
              kind: incPoses.victimPose,
              tImpact: tIncImpact,
              strideSpeed: speed,
              elapsed: sim.elapsed,
              seed: p.number,
            });
          } else {
            const distInc = Math.hypot(p.x - activeInc.x, p.y - activeInc.y);
            if (distInc < 15 && p.role !== 'gk') {
              desiredYaw = Math.atan2(rwx - wx, rwz - wz);
              applySoccerPose(entry.rig, {
                kind: 'protest',
                tImpact: tIncImpact,
                strideSpeed: speed,
                elapsed: sim.elapsed,
                seed: p.number,
              });
            } else {
              applySoccerPose(entry.rig, {
                kind: 'run',
                tImpact: 0,
                strideSpeed: sim.whistlePaused ? 0 : speed,
                elapsed: sim.elapsed,
                seed: p.number,
              });
            }
          }
        } else if (p.id === sim.injuredPlayerId) {
          applySoccerPose(entry.rig, {
            kind: 'injured-down',
            tImpact: 0.8,
            strideSpeed: 0,
            elapsed: sim.elapsed,
            seed: p.number,
          });
        } else if (sim.swarmActive && sim.swarmPlayerIds.includes(p.id)) {
          desiredYaw = Math.atan2(rwx - wx, rwz - wz);
          applySoccerPose(entry.rig, {
            kind: 'protest',
            tImpact: 0.5,
            strideSpeed: speed,
            elapsed: sim.elapsed,
            seed: p.number,
          });
        } else {
          applySoccerPose(entry.rig, {
            kind: 'run',
            tImpact: 0,
            strideSpeed: sim.whistlePaused ? 0 : speed,
            elapsed: sim.elapsed,
            seed: p.number,
          });
        }

        const dyaw = Math.atan2(
          Math.sin(desiredYaw - entry.yaw),
          Math.cos(desiredYaw - entry.yaw)
        );
        entry.yaw += dyaw * Math.min(1, dt * 10);
        entry.rig.root.rotation.y = entry.yaw;

        if (entry.rig.yellowRing) entry.rig.yellowRing.visible = p.yellowCards > 0;
        if (entry.rig.highlightRing) {
          entry.rig.highlightRing.visible = Boolean(
            activeInc && activeInc.offenderId === p.id
          );
        }
      }

      // Flashpoint 3D Beacon & Impact Shockwave Ring
      if (activeInc) {
        beaconGroup.visible = true;
        const incWX = pitchToWorldX(activeInc.x);
        const incWZ = pitchToWorldZ(activeInc.y);
        beaconGroup.position.set(incWX, 0, incWZ);
        const pulse = 1 + Math.sin(sim.elapsed * 7) * 0.14;
        beaconRing.scale.setScalar(pulse);
        beaconRingMat.color.setHex(sim.whistlePaused ? 0xfacc15 : 0xf97316);
        beaconCone.rotation.y += dt * 1.4;

        if (tIncImpact >= 0 && tIncImpact < 0.75) {
          impactShockRing.visible = true;
          impactShockRing.position.set(incWX, 0.07, incWZ);
          const u = tIncImpact / 0.75;
          impactShockRing.scale.setScalar(0.8 + u * 4.5);
          shockMat.opacity = Math.max(0, (1 - u) * 0.72);
        } else {
          impactShockRing.visible = false;
        }
      } else {
        beaconGroup.visible = false;
        impactShockRing.visible = false;
      }

      // Animate Touchline Managers
      const paceH = sim.homeHeat >= 52 ? Math.sin(sim.elapsed * 2.5) * 1.8 : 0;
      const paceA = sim.awayHeat >= 52 ? Math.cos(sim.elapsed * 2.5) * 1.8 : 0;
      stadium.homeManager.root.position.x = -14 + paceH;
      stadium.homeManager.root.visible = sim.homeManagerMood !== 'sent-off';
      stadium.homeManager.rightArm.rotation.x =
        sim.homeHeat >= 65 ? -1.8 + Math.sin(sim.elapsed * 9) * 0.45 : 0;
      stadium.awayManager.root.position.x = 14 + paceA;
      stadium.awayManager.root.visible = sim.awayManagerMood !== 'sent-off';
      stadium.awayManager.rightArm.rotation.x =
        sim.awayHeat >= 65 ? -1.8 + Math.cos(sim.elapsed * 9) * 0.45 : 0;

      // Subtle Animated Crowd Bounce
      const cheerSpeed = sim.crowdRespect > 72 ? 4.2 : 2.1;
      for (let i = 0; i < stadium.crowdBase.length; i++) {
        const cb = stadium.crowdBase[i];
        const hop = Math.max(0, Math.sin(sim.elapsed * cheerSpeed + cb.phase)) * 0.28;
        _dummyCrowd.position.set(cb.x, cb.y + hop, cb.z);
        _dummyCrowd.rotation.set(0, cb.rotY, 0);
        _dummyCrowd.scale.setScalar(cb.scale);
        _dummyCrowd.updateMatrix();
        stadium.crowdMesh.setMatrixAt(i, _dummyCrowd.matrix);
      }
      stadium.crowdMesh.instanceMatrix.needsUpdate = true;

      // 3D Camera Update
      const camMode = cameraModeRef.current;
      const focusX = activeInc ? pitchToWorldX(activeInc.x) : bwx;
      const focusZ = activeInc ? pitchToWorldZ(activeInc.y) : bwz;

      if (camMode === 'pov') {
        const bobY = rSpeed > 0.4 ? Math.abs(Math.sin(sim.headBobPhase)) * 0.085 : 0;
        const eyeY = 1.86 + bobY;
        if (Math.abs(camera.fov - 64) > 0.2) {
          camera.fov = THREE.MathUtils.damp(camera.fov, 64, 8, dt);
          camera.updateProjectionMatrix();
        }
        camera.position.set(rwx, eyeY, rwz);
        const cosP = Math.cos(sim.refLookPitch);
        _currentLook.set(
          rwx + Math.sin(sim.refYaw) * cosP * 12,
          eyeY + Math.sin(sim.refLookPitch) * 12,
          rwz + Math.cos(sim.refYaw) * cosP * 12
        );
        camera.lookAt(_currentLook);
      } else {
        if (Math.abs(camera.fov - 44) > 0.2) {
          camera.fov = THREE.MathUtils.damp(camera.fov, 44, 8, dt);
          camera.updateProjectionMatrix();
        }
        if (camMode === 'follow') {
          const backX = rwx - Math.sin(sim.refYaw) * 9.5;
          const backZ = rwz - Math.cos(sim.refYaw) * 9.5;
          _camTargetPos.set(backX, 5.4, backZ);
          _camTargetLook.set(
            THREE.MathUtils.clamp((rwx + focusX) * 0.5, -45, 45),
            1.2,
            THREE.MathUtils.clamp((rwz + focusZ) * 0.5, -28, 28)
          );
        } else if (camMode === 'tactical') {
          _camTargetPos.set(focusX * 0.25, 58, 38);
          _camTargetLook.set(focusX * 0.35, 0, focusZ * 0.25);
        } else {
          const zoomIn = activeInc ? 0.65 : 1;
          _camTargetPos.set(
            THREE.MathUtils.clamp(focusX * 0.62, -32, 32),
            25 * zoomIn + 6,
            THREE.MathUtils.clamp(focusZ * 0.4 + 38 * zoomIn + 8, 24, 54)
          );
          _camTargetLook.set(focusX * 0.78, 0.7, focusZ * 0.7);
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.2, dt);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camTargetLook.x, 5.8, dt);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camTargetLook.y, 5.8, dt);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camTargetLook.z, 5.8, dt);
        camera.lookAt(_currentLook);
      }

      renderer.render(scene, camera);

      // Throttled HUD Snapshot
      sim.hudAccum += dt;
      if (sim.hudAccum >= 0.08) {
        sim.hudAccum = 0;
        const homeRed = players.filter((p) => p.team === 'home' && p.redCarded).length;
        const awayRed = players.filter((p) => p.team === 'away' && p.redCarded).length;
        const refDist = Math.round(
          Math.hypot(
            sim.refX - (sim.activeIncident ? sim.activeIncident.x : sim.ballX),
            sim.refY - (sim.activeIncident ? sim.activeIncident.y : sim.ballY)
          )
        );
        onHudRef.current({
          mode,
          difficulty,
          weatherActive: resolvedWeather,
          matchMinute: Math.min(99, Math.floor(sim.matchMinute)),
          half: sim.half,
          addedTimeMin: sim.addedTimeMin,
          pendingStoppageSec: Math.round(sim.pendingStoppageSec),
          homeScore: sim.homeScore,
          awayScore: sim.awayScore,
          homeRedCount: homeRed,
          awayRedCount: awayRed,
          homeHeat: Math.round(sim.homeHeat),
          awayHeat: Math.round(sim.awayHeat),
          homeManagerMood: sim.homeManagerMood,
          awayManagerMood: sim.awayManagerMood,
          crowdRespect: Math.round(sim.crowdRespect),
          credibility: Math.round(sim.credibility),
          refStamina: Math.round(sim.refStamina),
          refDistanceMeters: refDist,
          autoTrackRef: sim.autoTrackRef,
          activeIncident: sim.activeIncident,
          advantageActive: sim.advantageActive,
          advantageTeam: sim.advantageTeam,
          advantageSecondsLeft: Math.max(0, sim.advantageSecondsLeft),
          whistlePaused: sim.whistlePaused,
          varOpen: sim.varOpen,
          varWalkingToBooth: sim.varWalkingToBooth,
          freeKickWallPending: sim.freeKickWallPending,
          sprayApplied: sim.sprayApplied,
          swarmActive: sim.swarmActive,
          swarmTeam: sim.swarmTeam,
          injuredPlayerPending: Boolean(sim.injuredPlayerId),
          injuredPlayerName: sim.injuredPlayerName,
          keeperEncroachedPending: sim.keeperEncroachedPending,
          headsetAlert: sim.headsetAlert,
          goalLineAlert: sim.goalLineAlert,
          shootoutActive: sim.shootoutActive,
          shootoutHome: sim.shootoutHome,
          shootoutAway: sim.shootoutAway,
          shootoutRound: sim.shootoutRound,
          decisionsTotal: sim.decisionsTotal,
          decisionsCorrect: sim.decisionsCorrect,
          varOverturns: sim.varOverturns,
          yellowsIssued: sim.yellowsIssued,
          redsIssued: sim.redsIssued,
          penaltiesAwarded: sim.penaltiesAwarded,
          gauntletIndex: sim.gauntletIndex,
          gauntletTotal: sim.gauntletTotal,
          liveBanner: sim.liveBanner,
          liveSubtext: sim.liveSubtext,
          incidentLog: [...sim.incidentLog],
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [difficulty, mode, runNonce, weather]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full select-none touch-none overflow-hidden"
      aria-label="3D Stadium Referee Viewport"
    />
  );
};
