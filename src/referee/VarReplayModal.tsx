import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getRecommendedPixelRatio } from '../utils/mobilePerf';
import {
  CheckCircle2,
  Crosshair,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PitchIncident, ReplayFrame } from '../types/referee';
import {
  BALL_RADIUS,
  buildSoccerActorRig,
  createContactShadowTexture,
  createFootballTexture,
  createFullPitchTurfTexture,
  HALF_L,
  HALF_W,
  pitchToWorldX,
  pitchToWorldZ,
  type RefActorRig,
} from './refereeModels';
import { applySoccerPose, resolveIncidentPoseKinds } from './refereePoses';

interface VarReplayModalProps {
  incident: PitchIncident;
  onClose: () => void;
}

export const VarReplayModal: React.FC<VarReplayModalProps> = ({ incident, onClose }) => {
  const frames = incident.replaySnapshot;
  const maxIdx = Math.max(0, frames.length - 1);
  const keyFocusIdx =
    incident.category === 'offside'
      ? Math.min(maxIdx, Math.max(0, incident.evidence.passFrameOffset))
      : Math.min(maxIdx, Math.max(0, incident.evidence.impactFrameOffset));

  const [frameIdx, setFrameIdx] = useState<number>(Math.max(0, keyFocusIdx - 12));
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<0.25 | 0.5 | 1>(0.5);
  const [zoomed, setZoomed] = useState<boolean>(true);
  const [showOffsideLines, setShowOffsideLines] = useState<boolean>(
    incident.category === 'offside'
  );
  const [showBioXray, setShowBioXray] = useState<boolean>(true);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneSyncRef = useRef<{
    applyFrame: (
      idx: number,
      offside: boolean,
      bio: boolean
    ) => void;
    setCameraZoom: (zoom: boolean) => void;
  } | null>(null);

  // Playback ticker
  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const intervalMs = Math.round(45 / speed);
    const id = window.setInterval(() => {
      setFrameIdx((prev) => {
        if (prev >= maxIdx) return 0;
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [frames.length, maxIdx, playing, speed]);

  // Mount Three.js 3D VAR Broadcast Replay Viewport once per incident
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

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
    renderer.setPixelRatio(getRecommendedPixelRatio(isSoftwareGl, 2, 1.25));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 360;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const disposables: { dispose: () => void }[] = [];

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x091322);
    scene.fog = new THREE.Fog(0x091322, 65, 190);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();
    disposables.push(envRT);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.25, 280);
    const ixW = pitchToWorldX(incident.x);
    const izW = pitchToWorldZ(incident.y);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 4.5;
    controls.maxDistance = 85;
    controls.target.set(ixW, 0.9, izW);
    camera.position.set(ixW + 3.2, 3.6, izW + 10.5);
    controls.update();

    // Lighting
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x143820, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7ed, 2.1);
    key.position.set(ixW + 18, 34, izW + 22);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -28;
    key.shadow.camera.right = 28;
    key.shadow.camera.top = 28;
    key.shadow.camera.bottom = -28;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    // 3D Turf Field
    const turfTex = createFullPitchTurfTexture(maxAniso);
    const turfGeo = new THREE.PlaneGeometry(115, 76);
    const turfMat = new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.9 });
    const turf = new THREE.Mesh(turfGeo, turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    scene.add(turf);
    disposables.push(turfTex, turfGeo, turfMat);

    // Outer Ground
    const outerGeo = new THREE.PlaneGeometry(220, 170);
    const outerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.04;
    scene.add(outer);
    disposables.push(outerGeo, outerMat);

    // Penalty Goal frames for spatial reference
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.44, 10);
    const barGeo = new THREE.CylinderGeometry(0.08, 0.08, 7.32, 10);
    disposables.push(postMat, postGeo, barGeo);
    for (const gx of [-HALF_L, HALF_L]) {
      const p1 = new THREE.Mesh(postGeo, postMat);
      p1.position.set(gx, 1.22, -3.66);
      const p2 = new THREE.Mesh(postGeo, postMat);
      p2.position.set(gx, 1.22, 3.66);
      const bar = new THREE.Mesh(barGeo, postMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(gx, 2.44, 0);
      scene.add(p1, p2, bar);
    }

    const shadowTex = createContactShadowTexture();
    disposables.push(shadowTex);

    // 22 3D Player Rigs keyed by frame player ID
    const varPlayerRigs = new Map<string, RefActorRig>();
    const samplePlayers = frames[0]?.players ?? [];
    samplePlayers.forEach((fp, idx) => {
      const rig = buildSoccerActorRig({
        jerseyHex: fp.number === 1
          ? fp.team === 'home'
            ? 0xf59e0b
            : 0x10b981
          : fp.team === 'home'
          ? 0xdc2626
          : 0x0284c7,
        shortsHex: fp.team === 'home' ? 0xf8fafc : 0x0f172a,
        skinHex: idx % 2 === 0 ? 0xf1c27d : 0xc68642,
        hairHex: idx % 3 === 0 ? 0x1c1917 : idx % 3 === 1 ? 0x451a03 : 0xd97706,
        isKeeper: fp.number === 1,
        squadNumber: fp.number,
        hairStyle: idx % 5,
        isCaptain: fp.number === 4 || fp.number === 6,
        shadowTex,
      });
      if (rig.highlightRing) {
        rig.highlightRing.visible = fp.id === incident.offenderId;
      }
      scene.add(rig.root);
      disposables.push(...rig.disposables);
      varPlayerRigs.set(fp.id, rig);
    });

    // Referee Rig
    const refRig = buildSoccerActorRig({
      jerseyHex: 0xfacc15,
      shortsHex: 0x09090b,
      skinHex: 0xf1c27d,
      hairHex: 0x1c1917,
      isReferee: true,
      shadowTex,
    });
    scene.add(refRig.root);
    disposables.push(...refRig.disposables);

    // 3D Ball
    const ballTex = createFootballTexture(maxAniso);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.42 });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);
    disposables.push(ballTex, ballGeo, ballMat);

    // 3D VAR Offside Calibration Laser Walls (Defender Blue & Attacker Red)
    const laserPlaneGeo = new THREE.PlaneGeometry(HALF_W * 2, 2.25);
    const laserFloorGeo = new THREE.BoxGeometry(0.14, 0.03, HALF_W * 2);

    const defWallMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const defFloorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const defWall = new THREE.Mesh(laserPlaneGeo, defWallMat);
    defWall.rotation.y = Math.PI / 2;
    defWall.position.y = 1.12;
    const defFloor = new THREE.Mesh(laserFloorGeo, defFloorMat);
    defFloor.position.y = 0.04;
    const defLaserGroup = new THREE.Group();
    defLaserGroup.add(defWall, defFloor);
    scene.add(defLaserGroup);

    const attWallMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const attFloorMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const attWall = new THREE.Mesh(laserPlaneGeo, attWallMat);
    attWall.rotation.y = Math.PI / 2;
    attWall.position.y = 1.12;
    const attFloor = new THREE.Mesh(laserFloorGeo, attFloorMat);
    attFloor.position.y = 0.045;
    const attLaserGroup = new THREE.Group();
    attLaserGroup.add(attWall, attFloor);
    scene.add(attLaserGroup);
    disposables.push(
      laserPlaneGeo,
      laserFloorGeo,
      defWallMat,
      defFloorMat,
      attWallMat,
      attFloorMat
    );

    // 3D Bio-Contact Sensor Torus & Halo at Incident Point
    const sensorGeo = new THREE.TorusGeometry(1.5, 0.07, 12, 36);
    const sensorMat = new THREE.MeshBasicMaterial({
      color:
        incident.evidence.ballTouchedFirst && incident.category === 'tackle'
          ? 0x10b981
          : 0xf59e0b,
      transparent: true,
      opacity: 0.9,
    });
    const sensorRing = new THREE.Mesh(sensorGeo, sensorMat);
    sensorRing.rotation.x = Math.PI / 2;
    sensorRing.position.set(ixW, 0.08, izW);
    scene.add(sensorRing);
    disposables.push(sensorGeo, sensorMat);

    // Coalesced On-Demand Rendering (safe on both GPU and Software WebGL)
    let disposed = false;
    let renderId = 0;
    let renderBusy = false;
    let renderDirty = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        renderId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          renderId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          renderId = window.setTimeout(cb, 80);
        }
      };
      renderId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      renderId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const onControlsChange = () => requestRender();
    controls.addEventListener('change', onControlsChange);

    const handleResize = () => {
      if (!container) return;
      const rw = container.clientWidth || 640;
      const rh = container.clientHeight || 360;
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    const poses = resolveIncidentPoseKinds(incident);
    const atkRight = incident.victimAttacksRight ?? incident.x >= 52.5;
    const dirWorldYaw = atkRight ? Math.PI / 2 : -Math.PI / 2;

    sceneSyncRef.current = {
      applyFrame: (idx, offside, bio) => {
        const clampedIdx = Math.min(maxIdx, Math.max(0, idx));
        const frame: ReplayFrame | undefined = frames[clampedIdx];
        if (!frame) return;

        const bx = pitchToWorldX(frame.ballX);
        const bz = pitchToWorldZ(frame.ballY);
        ballMesh.position.set(bx, BALL_RADIUS + frame.ballZ, bz);

        const rx = pitchToWorldX(frame.refX);
        const rz = pitchToWorldZ(frame.refY);
        refRig.root.position.set(rx, 0, rz);
        refRig.root.rotation.y = Math.atan2(bx - rx, bz - rz);

        const tImpact = THREE.MathUtils.clamp(
          (clampedIdx - incident.evidence.impactFrameOffset) / 11,
          -0.9,
          1.0
        );
        const replayElapsed = clampedIdx * 0.09;

        for (const fp of frame.players) {
          const rig = varPlayerRigs.get(fp.id);
          if (!rig) continue;
          rig.root.visible = !fp.redCarded;
          if (fp.redCarded) continue;
          const px = pitchToWorldX(fp.x);
          const pz = pitchToWorldZ(fp.y);
          rig.root.position.set(px, 0, pz);

          if (fp.id === incident.offenderId) {
            rig.root.rotation.y =
              poses.offenderPose === 'plead-innocent'
                ? Math.atan2(rx - px, rz - pz)
                : dirWorldYaw;
            applySoccerPose(rig, {
              kind: poses.offenderPose,
              tImpact,
              strideSpeed: 8.5,
              elapsed: replayElapsed,
              seed: fp.number,
            });
          } else if (fp.id === incident.victimId) {
            rig.root.rotation.y =
              incident.category === 'handball' || incident.category === 'dissent'
                ? Math.atan2(rx - px, rz - pz)
                : dirWorldYaw;
            applySoccerPose(rig, {
              kind: poses.victimPose,
              tImpact,
              strideSpeed: 9.0,
              elapsed: replayElapsed,
              seed: fp.number,
            });
          } else {
            rig.root.rotation.y = Math.atan2(bx - px, bz - pz);
            applySoccerPose(rig, {
              kind: 'run',
              tImpact: 0,
              strideSpeed: 5.0,
              elapsed: replayElapsed,
              seed: fp.number,
            });
          }

          if (rig.yellowRing) rig.yellowRing.visible = fp.yellowCards > 0;
        }

        // Update 3D Offside Calibration Planes
        if (offside && frame.players.length > 0) {
          const attackingRight = incident.x >= 52.5;
          const defendingTeam = incident.teamAtFault === 'home' ? 'away' : 'home';
          const defenders = frame.players
            .filter((p) => !p.redCarded && p.team === defendingTeam)
            .sort((a, b) => (attackingRight ? b.x - a.x : a.x - b.x));
          const secondLastDef = defenders[1] ?? defenders[0];
          const attacker =
            frame.players.find((p) => p.id === incident.offenderId) ??
            frame.players.find((p) => p.team === incident.teamAtFault);

          defLaserGroup.visible = Boolean(secondLastDef);
          if (secondLastDef) defLaserGroup.position.x = pitchToWorldX(secondLastDef.x);

          attLaserGroup.visible = Boolean(attacker);
          if (attacker) attLaserGroup.position.x = pitchToWorldX(attacker.x);
        } else {
          defLaserGroup.visible = false;
          attLaserGroup.visible = false;
        }

        sensorRing.visible =
          bio && Math.abs(idx - incident.evidence.impactFrameOffset) <= 10;

        requestRender();
      },
      setCameraZoom: (zoom) => {
        if (zoom) {
          controls.target.set(ixW, 0.9, izW);
          camera.position.set(ixW + 3.2, 3.6, izW + 10.5);
        } else {
          controls.target.set(0, 0.5, 0);
          camera.position.set(0, 32, 48);
        }
        controls.update();
        requestRender();
      },
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(renderId);
      clearTimeout(renderId);
      resizeObs.disconnect();
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      sceneSyncRef.current = null;
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [frames, incident, maxIdx]);

  // Sync frame & tool toggles into the 3D VAR scene
  useEffect(() => {
    sceneSyncRef.current?.applyFrame(frameIdx, showOffsideLines, showBioXray);
  }, [frameIdx, showBioXray, showOffsideLines]);

  useEffect(() => {
    sceneSyncRef.current?.setCameraZoom(zoomed);
  }, [zoomed]);

  const atPassFrame = Math.abs(frameIdx - incident.evidence.passFrameOffset) <= 2;
  const atImpactFrame = Math.abs(frameIdx - incident.evidence.impactFrameOffset) <= 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-3 sm:p-6">
      <div className="w-full max-w-4xl rounded-2xl border border-stone-700 bg-stone-900 text-stone-100 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* VAR Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-5 py-3.5 bg-stone-950">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-amber-400">
                3D PITCHSIDE VAR MONITOR · {incident.minute}&apos;
              </span>
              <span aria-hidden="true" className="text-stone-600">
                ·
              </span>
              <span className="text-sm font-bold text-stone-100">{incident.title}</span>
            </div>
            <p className="text-xs text-stone-400">
              Drag 3D view to orbit angles · Scrub frames to inspect contact order, arm silhouette, or 3D offside laser planes.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Make Final Call</span>
          </button>
        </div>

        {/* 3D Replay Viewport + Telemetry Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto">
          <div className="lg:col-span-8 p-4 space-y-3">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-stone-800 bg-stone-950">
              <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
              <div className="pointer-events-none absolute top-3 left-3 font-mono text-[11px] font-semibold bg-stone-950/90 border border-stone-700 px-2.5 py-1 rounded-lg text-stone-200 tabular-nums">
                3D CAM · FRAME {frameIdx + 1}/{frames.length} · {speed}x
                {atPassFrame ? ' · PASS POINT' : atImpactFrame ? ' · IMPACT POINT' : ''}
              </div>
              <div className="pointer-events-none absolute bottom-2.5 right-3 font-mono text-[10px] text-stone-300 bg-stone-950/85 border border-stone-800 px-2 py-0.5 rounded">
                Drag to Orbit · Scroll to Zoom
              </div>
            </div>

            {/* Frame Scrubber */}
            <div className="space-y-2 rounded-xl border border-stone-800 bg-stone-950/70 p-3">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={maxIdx}
                  value={frameIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setFrameIdx(Number(e.target.value));
                  }}
                  aria-label="VAR Replay Timeline"
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setFrameIdx((i) => Math.max(0, i - 1));
                    }}
                    className="rounded-lg bg-stone-800 hover:bg-stone-700 p-2 text-stone-200"
                    title="Previous Frame"
                  >
                    <SkipBack className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-stone-950"
                  >
                    {playing ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setFrameIdx((i) => Math.min(maxIdx, i + 1));
                    }}
                    className="rounded-lg bg-stone-800 hover:bg-stone-700 p-2 text-stone-200"
                    title="Next Frame"
                  >
                    <SkipForward className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setFrameIdx(keyFocusIdx);
                    }}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-[11px] font-mono font-bold text-amber-300"
                  >
                    Jump to Key Frame
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {([0.25, 0.5, 1] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSpeed(s)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-mono font-bold transition-colors ${
                        speed === s
                          ? 'bg-stone-100 text-stone-950'
                          : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: VAR Technical Feeds & Tools */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-stone-800 p-4 space-y-4 bg-stone-900/90">
            <div className="space-y-2">
              <div className="text-xs font-bold text-stone-300">3D Camera &amp; Laser Tools</div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    zoomed
                      ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-300'
                      : 'border-stone-700 bg-stone-800/70 text-stone-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {zoomed ? (
                      <ZoomIn className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ZoomOut className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{zoomed ? 'Close-Up 3D Angle' : 'Wide Stadium 3D Cam'}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOffsideLines((v) => !v)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    showOffsideLines
                      ? 'border-sky-500/50 bg-sky-950/35 text-sky-300'
                      : 'border-stone-700 bg-stone-800/70 text-stone-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                    <span>3D Offside Laser Walls</span>
                  </span>
                  <span className="font-mono text-[10px]">
                    {showOffsideLines ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBioXray((v) => !v)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    showBioXray
                      ? 'border-amber-500/50 bg-amber-950/35 text-amber-300'
                      : 'border-stone-700 bg-stone-800/70 text-stone-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Crosshair className="w-4 h-4" aria-hidden="true" />
                    <span>3D Contact Sensor Ring</span>
                  </span>
                  <span className="font-mono text-[10px]">{showBioXray ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* Technical Incident Evidence Telemetry */}
            <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3.5 space-y-2.5 text-xs">
              <div className="font-bold text-amber-400 font-mono">
                VAR TECHNICAL READOUT
              </div>

              <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                <span className="text-stone-400">Location</span>
                <span className="font-semibold text-stone-100">
                  {incident.inPenaltyBox ? 'Inside 18-Yd Box' : 'Outside Penalty Area'}
                </span>
              </div>

              <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                <span className="text-stone-400">Ball Touched First</span>
                <span
                  className={`font-mono font-bold ${
                    incident.evidence.ballTouchedFirst ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {incident.evidence.ballTouchedFirst ? 'YES (CLEAN)' : 'NO (LATE CONTACT)'}
                </span>
              </div>

              <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                <span className="text-stone-400">Force / Intensity</span>
                <span className="font-mono font-bold text-stone-100">
                  {incident.evidence.contactSeverity}/100
                </span>
              </div>

              {incident.category === 'offside' && (
                <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                  <span className="text-stone-400">VAR Margin</span>
                  <span
                    className={`font-mono font-bold ${
                      incident.evidence.offsideMarginCm > 0
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {incident.evidence.offsideMarginCm > 0
                      ? `+${incident.evidence.offsideMarginCm}cm OFFSIDE`
                      : `${incident.evidence.offsideMarginCm}cm ONSIDE`}
                  </span>
                </div>
              )}

              {incident.category === 'handball' && (
                <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                  <span className="text-stone-400">Arm Silhouette</span>
                  <span
                    className={`font-mono font-bold ${
                      incident.evidence.handballUnnaturalArm
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {incident.evidence.handballUnnaturalArm
                      ? 'UNNATURAL / EXTENDED'
                      : 'TUCKED BY BODY'}
                  </span>
                </div>
              )}

              {incident.evidence.isSimulationDive && (
                <div className="flex justify-between gap-2 border-b border-stone-800/80 pb-1.5">
                  <span className="text-stone-400">Foot Contact</span>
                  <span className="font-mono font-bold text-amber-400">
                    NO CONTACT (DIVE)
                  </span>
                </div>
              )}

              {incident.evidence.isLastDefenderDogso && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-400">Cover Defender</span>
                  <span className="font-mono font-bold text-rose-400">
                    LAST MAN (DOGSO)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
