import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  CloudLightning,
  CloudRain,
  Copy,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Sunset,
  Timer,
  Trophy,
  Users,
  Wifi,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  DRIFT_TRACKS,
  getDriftTrackById,
  sampleClosedTrackSpline,
} from '../data/driftTracks';
import { DriftViewport } from '../drift/DriftViewport';
import { useFullscreen } from '../hooks/useFullscreen';
import {
  DRIFT_CAR_CLASSES,
  DRIFT_LIVERIES,
  getDriftCarClassById,
  type DriftAiDifficulty,
  type DriftCameraMode,
  type DriftCarClassId,
  type DriftGameMode,
  type DriftGhostSample,
  type DriftHudSnapshot,
  type DriftInputState,
  type DriftLiveryId,
  type DriftPeerPacket,
  type DriftPhase,
  type DriftRunSummary,
  type DriftStandingEntry,
  type DriftTimeOfDay,
  type DriftTouchConfig,
  type DriftTrackId,
  type DriftWeatherMode,
  type OnlineDriftRoom,
  type StoredDriftProgress,
} from '../types/drift';
import {
  ARCADE_UNLOCKABLES,
  type StoredArcadeState,
} from '../types/arcade';
import {
  isItemUnlocked,
  loadArcadeState,
  recordDailyProgress,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import { driftAudio } from '../utils/driftAudio';
import {
  DEFAULT_DRIFT_TOUCH_CONFIG,
  loadDriftProgress,
  recordDriftRunResult,
  saveDriftSelection,
} from '../utils/storage';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInGuestAnonymously } from '../firebase';
import {
  isDefaultNickname,
  loadUserNickname,
  NICKNAME_CHANGED_EVENT,
  saveUserNickname,
  sanitizeNickname,
  sanitizeRoomCode,
} from '../engine/onlineChessService';
import {
  buildDriftInviteUrl,
  cancelDriftRoom,
  createDriftRoom,
  fetchDriftRoomById,
  finishDriftRace,
  joinDriftRoom,
  subscribeDriftRoom,
  subscribePublicDriftRooms,
  updateDriftRoomSignaling,
  DriftPeerSession,
  type WebRtcConnectionState,
} from '../engine/onlineDriftService';

import { isBanActive } from '../engine/adminService';
import type { BannedUserRecord } from '../types/admin';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';
import { useStaffBadges } from '../hooks/useStaffBadges';
import { StaffBadge, getStaffTileClasses } from './StaffBadge';

interface DriftGameWorkspaceProps {
  soundEnabled: boolean;
  onBackToHub?: () => void;
  onStatsChange?: () => void;
  initialDriftRoomCode?: string | null;
  onClearInitialDriftRoomCode?: () => void;
  publicLobbiesEnabled?: boolean;
  guestPlayEnabled?: boolean;
  multiplayerFrozen?: boolean;
  activeBan?: BannedUserRecord | null;
  featuredTrackId?: string;
  adminNicknameOverride?: string;
}

interface CupStandingDriver {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  points: number;
}

interface CupState {
  active: boolean;
  round: number;
  trackIds: DriftTrackId[];
  standings: CupStandingDriver[];
}

const CUP_POINTS_TABLE = [25, 18, 15, 12];

function pickCupTracks(startTrackId: DriftTrackId): DriftTrackId[] {
  const idx = Math.max(0, DRIFT_TRACKS.findIndex((t) => t.id === startTrackId));
  const len = DRIFT_TRACKS.length;
  return [
    DRIFT_TRACKS[idx].id,
    DRIFT_TRACKS[(idx + 4) % len].id,
    DRIFT_TRACKS[(idx + 8) % len].id,
  ];
}

const INITIAL_HUD: DriftHudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0,
  gear: 1,
  nitroPct: 100,
  isDrifting: false,
  isDrafting: false,
  slipstreamPct: 0,
  drsActive: false,
  tireWearPct: 100,
  aeroHealthPct: 100,
  inPitLane: false,
  pitProgressPct: 0,
  pitStopsMade: 0,
  eliminationCountdownSec: 24,
  eliminatedCount: 0,
  inApexZone: false,
  activeDriftPts: 0,
  driftMultiplier: 1,
  bankedDriftScore: 0,
  lap: 1,
  totalLaps: 3,
  lapProgress: 0,
  position: 4,
  totalCars: 4,
  currentLapMs: 0,
  bestLapMs: 0,
  totalRaceMs: 0,
  countdownSec: 3,
  countdownGo: false,
  playerX: 0,
  playerZ: -110,
  ghostX: null,
  ghostZ: null,
  rivals: [],
  standings: [],
  offTrack: false,
  calloutText: '',
  calloutTone: 'apex',
  calloutNonce: 0,
};

function formatRaceMs(ms: number): string {
  if (!ms || ms <= 0) return '—';
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  const tenths = Math.floor((ms % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(tenths).padStart(2, '0')}`;
}

function formatOrdinalPlace(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

export const DriftGameWorkspace: React.FC<DriftGameWorkspaceProps> = ({
  soundEnabled,
  onBackToHub,
  onStatsChange,
  initialDriftRoomCode,
  onClearInitialDriftRoomCode,
  publicLobbiesEnabled = true,
  guestPlayEnabled = true,
  multiplayerFrozen = false,
  activeBan = null,
  featuredTrackId = '',
  adminNicknameOverride,
}) => {
  const [progress, setProgress] = useState<StoredDriftProgress>(() => loadDriftProgress());
  const [trackId, setTrackId] = useState<DriftTrackId>(() => {
    if (featuredTrackId && DRIFT_TRACKS.some((t) => t.id === featuredTrackId)) {
      return featuredTrackId as DriftTrackId;
    }
    return loadDriftProgress().selectedTrackId;
  });
  const [liveryId, setLiveryId] = useState<DriftLiveryId>(() => loadDriftProgress().selectedLiveryId);
  const [carClass, setCarClass] = useState<DriftCarClassId>(
    () => loadDriftProgress().selectedCarClass ?? 'gt3'
  );
  const [gameMode, setGameMode] = useState<DriftGameMode>(
    () => loadDriftProgress().selectedGameMode ?? 'race'
  );
  const [aiDifficulty, setAiDifficulty] = useState<DriftAiDifficulty>(
    () => loadDriftProgress().selectedAiDifficulty ?? 'pro'
  );
  const [weather, setWeather] = useState<DriftWeatherMode>(
    () => loadDriftProgress().selectedWeather ?? 'clear'
  );
  const [timeOfDay, setTimeOfDay] = useState<DriftTimeOfDay>(
    () => loadDriftProgress().selectedTimeOfDay ?? 'auto'
  );
  const [touchConfig, setTouchConfig] = useState<DriftTouchConfig>(
    () => loadDriftProgress().touchConfig ?? { ...DEFAULT_DRIFT_TOUCH_CONFIG }
  );
  const [cupState, setCupState] = useState<CupState | null>(null);
  const [controlsModalOpen, setControlsModalOpen] = useState<boolean>(false);
  const [phase, setPhase] = useState<DriftPhase>('ready');
  const [cameraMode, setCameraMode] = useState<DriftCameraMode>('chase');
  const [runNonce, setRunNonce] = useState<number>(0);
  const [hud, setHud] = useState<DriftHudSnapshot>(INITIAL_HUD);
  const [summary, setSummary] = useState<DriftRunSummary | null>(null);
  const [arcadeState, setArcadeState] = useState<StoredArcadeState>(() => loadArcadeState());
  const [liveryNotice, setLiveryNotice] = useState<string>('');
  const [touchMode, setTouchMode] = useState<boolean>(() =>
    typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
  const [autoGas, setAutoGas] = useState<boolean>(true);
  const [steerKnobVisual, setSteerKnobVisual] = useState<number>(0);

  // Online Multiplayer State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(() => auth.currentUser?.uid ?? null);
  const staffBadges = useStaffBadges(firebaseUser);
  const [activeOnlineRoom, setActiveOnlineRoom] = useState<OnlineDriftRoom | null>(null);
  const [publicRooms, setPublicRooms] = useState<OnlineDriftRoom[]>([]);
  const [showOnlineModal, setShowOnlineModal] = useState<boolean>(false);
  const [onlineNickname, setOnlineNickname] = useState<string>('ApexRacer');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineCreating, setOnlineCreating] = useState<boolean>(false);
  const [onlineJoining, setOnlineJoining] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [webrtcState, setWebrtcState] = useState<WebRtcConnectionState>('new');
  const [webrtcPingMs, setWebrtcPingMs] = useState<number>(0);
  const [multiplayerVisibility, setMultiplayerVisibility] = useState<'public' | 'link'>('public');
  const [multiplayerLaps, setMultiplayerLaps] = useState<number>(2);

  const onlinePeerPacketRef = useRef<DriftPeerPacket | null>(null);
  const peerSessionRef = useRef<DriftPeerSession | null>(null);

  const activeCarClass = useMemo(() => getDriftCarClassById(carClass), [carClass]);

  const updateTouchConfig = useCallback((patch: Partial<DriftTouchConfig>) => {
    setTouchConfig((prev) => {
      const next = { ...prev, ...patch };
      setProgress(saveDriftSelection({ touchConfig: next }));
      return next;
    });
  }, []);

  const {
    containerRef: driftFullscreenRef,
    isFullscreen,
    toggleFullscreen,
  } = useFullscreen<HTMLDivElement>();

  const driftHudRef = useRef(hud);
  driftHudRef.current = hud;

  useLiveArcadeReporter({
    active: (phase === 'running' || phase === 'paused') && !activeOnlineRoom,
    gameId: 'drift',
    nickname: adminNicknameOverride || onlineNickname,
    modeLabel: `${gameMode.toUpperCase()} · ${activeCarClass.name}`,
    opponentLabel:
      gameMode === 'time-attack'
        ? 'Ghost Time Attack'
        : `AI Pack (${aiDifficulty.toUpperCase()})`,
    headline: `P${hud.position}/${hud.totalCars} · Lap ${hud.lap}/${hud.totalLaps} · ${Math.round(hud.speedKmh)} km/h`,
    resetKey: `${runNonce}-${trackId}-${gameMode}`,
    getStatePayload: () => {
      const h = driftHudRef.current;
      return {
        trackId,
        mode: gameMode,
        speed: Math.round(h.speedKmh),
        lap: h.lap,
        totalLaps: h.totalLaps,
        pos: h.position,
        totalCars: h.totalCars,
        nitro: Math.round(h.nitroPct),
        driftPts: Math.round(h.bankedDriftScore + h.activeDriftPts),
        px: Math.round(h.playerX),
        pz: Math.round(h.playerZ),
        rivals: h.rivals.slice(0, 5).map((r) => ({
          n: (r.name || 'Rival').slice(0, 18),
          x: Math.round(r.x),
          z: Math.round(r.z),
          c: r.color,
        })),
      };
    },
  });

  const inputRef = useRef<DriftInputState>({
    throttle: false,
    brake: false,
    left: false,
    right: false,
    steerAxis: 0,
    handbrake: false,
    nitro: false,
  });

  const steerPointerIdRef = useRef<number | null>(null);
  const manualGasActiveRef = useRef<boolean>(false);

  const activeTrack = useMemo(() => getDriftTrackById(trackId), [trackId]);
  const trackRecord = progress.records[trackId];

  // Minimap SVG path data for active track
  const minimapPath = useMemo(() => {
    const sampled = sampleClosedTrackSpline(activeTrack, 96);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of sampled.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 22;
    const span = Math.max(maxX - minX, maxZ - minZ, 1) + pad * 2;
    const mapX = (x: number) => ((x - minX + pad) / span) * 100;
    const mapZ = (z: number) => ((z - minZ + pad) / span) * 100;
    const d =
      sampled.points
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapZ(p.z).toFixed(1)}`)
        .join(' ') + ' Z';
    return { d, mapX, mapZ };
  }, [activeTrack]);

  const onlinePeerProfile = useMemo(() => {
    if (!activeOnlineRoom) return null;
    const currentUser = auth.currentUser;
    const isHost = currentUser ? activeOnlineRoom.hostUid === currentUser.uid : true;
    if (isHost) {
      return {
        name: activeOnlineRoom.guestName || 'Waiting for Rival...',
        liveryId: (activeOnlineRoom.guestLiveryId || 'solar-flare') as DriftLiveryId,
        carClass: (activeOnlineRoom.guestCarClass || 'gt3') as DriftCarClassId,
        isHost: true,
      };
    } else {
      return {
        name: activeOnlineRoom.hostName || 'Host Driver',
        liveryId: (activeOnlineRoom.hostLiveryId || 'emerald-gt') as DriftLiveryId,
        carClass: (activeOnlineRoom.hostCarClass || 'gt3') as DriftCarClassId,
        isHost: false,
      };
    }
  }, [activeOnlineRoom]);

  const setupPeerSession = useCallback(async (roomId: string, isHost: boolean) => {
    if (peerSessionRef.current) {
      peerSessionRef.current.destroy();
      peerSessionRef.current = null;
    }
    const session = new DriftPeerSession(roomId, isHost, {
      onStateChange: (state, pingMs) => {
        setWebrtcState(state);
        setWebrtcPingMs(pingMs);
      },
      onRemotePacket: (pkt) => {
        onlinePeerPacketRef.current = pkt;
      },
    });
    peerSessionRef.current = session;
    await session.initialize();
  }, []);

  const handleSendPeerTelemetry = useCallback((pkt: DriftPeerPacket) => {
    if (peerSessionRef.current) {
      peerSessionRef.current.sendTelemetry(pkt);
    }
  }, []);

  // Load user auth & nickname on mount
  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setFirebaseUser(u);
      setFirebaseUid(u?.uid ?? null);
      if (u) {
        try {
          const nick = await loadUserNickname(u);
          if (nick && active) {
            setOnlineNickname(
              adminNicknameOverride && !isDefaultNickname(adminNicknameOverride)
                ? adminNicknameOverride.trim()
                : nick
            );
          }
        } catch {
          // Continue
        }
      }
    });

    if (!auth.currentUser) {
      signInGuestAnonymously().catch(() => {});
    }

    return () => {
      active = false;
      unsubAuth();
    };
  }, [adminNicknameOverride]);

  useEffect(() => {
    if (adminNicknameOverride && adminNicknameOverride.trim()) {
      setOnlineNickname(adminNicknameOverride.trim());
    }
  }, [adminNicknameOverride]);

  useEffect(() => {
    const handleNickEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ nickname?: string }>).detail;
      if (detail?.nickname && detail.nickname.trim()) {
        setOnlineNickname(detail.nickname.trim());
      }
    };
    window.addEventListener(NICKNAME_CHANGED_EVENT, handleNickEvent);
    return () => window.removeEventListener(NICKNAME_CHANGED_EVENT, handleNickEvent);
  }, []);

  // Handle invite links (?driftRoom=APEX842) or initial props
  useEffect(() => {
    const rawCode =
      initialDriftRoomCode ||
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('driftRoom')
        : null);
    if (!rawCode) return;
    const clean = sanitizeRoomCode(rawCode);
    if (clean.length < 4) return;

    fetchDriftRoomById(clean)
      .then(async (room) => {
        if (!room) {
          setOnlineError(`Room ${clean} was not found or has closed.`);
          setShowOnlineModal(true);
          onClearInitialDriftRoomCode?.();
          return;
        }
        let user = auth.currentUser;
        if (!user) user = await signInGuestAnonymously();
        const nick = await loadUserNickname(user);
        setOnlineNickname(nick);
        if (room.status === 'open' && room.hostUid !== user.uid) {
          const joined = await joinDriftRoom({
            roomId: room.id,
            user,
            nickname: nick,
            liveryId,
            carClass,
          });
          setActiveOnlineRoom(joined);
          setTrackId(joined.trackId);
          setMultiplayerLaps(joined.laps);
          setGameMode('multiplayer');
          setPhase('running');
          setRunNonce((n) => n + 1);
          await setupPeerSession(joined.id, false);
          driftAudio.playCountdown(soundEnabled, 3);
        } else {
          setActiveOnlineRoom(room);
          setTrackId(room.trackId);
          setMultiplayerLaps(room.laps);
          setGameMode('multiplayer');
          setPhase('ready');
          await setupPeerSession(room.id, room.hostUid === user.uid);
        }
        onClearInitialDriftRoomCode?.();
      })
      .catch((err) => {
        setOnlineError(err instanceof Error ? err.message : 'Unable to join room.');
        setShowOnlineModal(true);
      });
  }, [carClass, initialDriftRoomCode, liveryId, onClearInitialDriftRoomCode, setupPeerSession, soundEnabled]);

  // Subscribe to public lobbies when modal is open & authenticated
  useEffect(() => {
    if (!showOnlineModal || !firebaseUid) {
      setPublicRooms([]);
      return;
    }
    const unsub = subscribePublicDriftRooms(
      (rooms) => {
        setPublicRooms(rooms);
      },
      () => {}
    );
    return () => unsub();
  }, [firebaseUid, showOnlineModal]);

  // Subscribe to active online room
  useEffect(() => {
    if (!activeOnlineRoom?.id || !firebaseUid) return;
    const currentRoomId = activeOnlineRoom.id;
    const unsub = subscribeDriftRoom(
      currentRoomId,
      async (room) => {
        setActiveOnlineRoom(room);
        if (room.trackId && room.trackId !== trackId) {
          setTrackId(room.trackId);
        }
        if (room.laps && room.laps !== multiplayerLaps) {
          setMultiplayerLaps(room.laps);
        }

        const currentUser = auth.currentUser;
        const isHost = currentUser ? room.hostUid === currentUser.uid : true;

        if (isHost && room.webrtcAnswer && peerSessionRef.current) {
          await peerSessionRef.current.handleGuestAnswer(room.webrtcAnswer);
        }
        if (!isHost && room.webrtcOffer && peerSessionRef.current) {
          const answer = await peerSessionRef.current.handleHostOffer(room.webrtcOffer);
          if (answer) {
            await updateDriftRoomSignaling({
              roomId: room.id,
              isHost: false,
              answer,
            });
          }
        }
        if (peerSessionRef.current) {
          const remoteCandidates = isHost ? room.guestCandidates : room.hostCandidates;
          if (remoteCandidates && remoteCandidates.length > 0) {
            await peerSessionRef.current.addRemoteCandidates(remoteCandidates);
          }
          const fallbackTel = isHost ? room.guestTelemetry : room.hostTelemetry;
          if (fallbackTel) {
            peerSessionRef.current.receiveFallbackTelemetry(fallbackTel);
          }
        }

        // If room became active and host was waiting, start race countdown!
        if (room.status === 'active' && phase === 'ready') {
          setPhase('running');
          setRunNonce((n) => n + 1);
          driftAudio.playCountdown(soundEnabled, 3);
        }
      },
      () => {}
    );

    return () => unsub();
  }, [activeOnlineRoom?.id, firebaseUid, multiplayerLaps, phase, soundEnabled, trackId]);

  const handleLeaveOnlineRoom = useCallback(async () => {
    const leavingRoom = activeOnlineRoom;
    const currentUser = auth.currentUser;
    if (peerSessionRef.current) {
      peerSessionRef.current.destroy();
      peerSessionRef.current = null;
    }
    onlinePeerPacketRef.current = null;
    setActiveOnlineRoom(null);
    setWebrtcState('new');
    setWebrtcPingMs(0);
    setGameMode('race');
    setPhase('ready');

    if (
      leavingRoom &&
      currentUser &&
      leavingRoom.hostUid === currentUser.uid &&
      leavingRoom.status === 'open'
    ) {
      await cancelDriftRoom(leavingRoom.id).catch(() => {});
    }
  }, [activeOnlineRoom]);

  const driftBannedNow = isBanActive(activeBan);
  const driftMatchmakingBlocked = driftBannedNow || multiplayerFrozen;

  useEffect(() => {
    if (adminNicknameOverride) {
      setOnlineNickname(adminNicknameOverride);
    }
  }, [adminNicknameOverride]);

  const handleCreateOnlineRoom = async () => {
    if (driftBannedNow) {
      setOnlineError(`Online access suspended: ${activeBan?.reason || 'Moderator action'}`);
      return;
    }
    if (multiplayerFrozen) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    if (multiplayerVisibility === 'public' && !publicLobbiesEnabled) {
      setOnlineError('Public Drift lobbies are paused by an administrator. Use Invite Code Only.');
      return;
    }
    setOnlineError(null);
    setOnlineCreating(true);
    try {
      let user = auth.currentUser;
      if (!user) {
        if (!guestPlayEnabled) {
          throw new Error('Guest online play is paused by an administrator. Sign in with Google first.');
        }
        user = await signInGuestAnonymously();
      } else if (user.isAnonymous && !guestPlayEnabled) {
        throw new Error('Guest online play is paused by an administrator. Sign in with Google first.');
      }
      const nick = sanitizeNickname(onlineNickname, user.displayName || 'Driver');
      await saveUserNickname(user, nick);
      const room = await createDriftRoom({
        user,
        nickname: nick,
        trackId,
        laps: multiplayerLaps,
        liveryId,
        carClass,
        visibility: multiplayerVisibility,
      });
      setActiveOnlineRoom(room);
      setGameMode('multiplayer');
      setPhase('ready');
      setShowOnlineModal(false);
      await setupPeerSession(room.id, true);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setOnlineCreating(false);
    }
  };

  const handleJoinOnlineRoom = async (codeToJoin?: string) => {
    if (driftBannedNow) {
      setOnlineError(`Online access suspended: ${activeBan?.reason || 'Moderator action'}`);
      return;
    }
    if (multiplayerFrozen) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    const code = sanitizeRoomCode(codeToJoin || roomCodeInput);
    if (code.length < 4) {
      setOnlineError('Please enter a valid 4-6 character room code.');
      return;
    }
    setOnlineError(null);
    setOnlineJoining(true);
    try {
      let user = auth.currentUser;
      if (!user) {
        if (!guestPlayEnabled) {
          throw new Error('Guest online play is paused by an administrator. Sign in with Google first.');
        }
        user = await signInGuestAnonymously();
      } else if (user.isAnonymous && !guestPlayEnabled) {
        throw new Error('Guest online play is paused by an administrator. Sign in with Google first.');
      }
      const nick = sanitizeNickname(onlineNickname, user.displayName || 'Rival');
      await saveUserNickname(user, nick);
      const room = await joinDriftRoom({
        roomId: code,
        user,
        nickname: nick,
        liveryId,
        carClass,
      });
      setActiveOnlineRoom(room);
      setTrackId(room.trackId);
      setMultiplayerLaps(room.laps);
      setGameMode('multiplayer');
      setPhase('running');
      setRunNonce((n) => n + 1);
      setShowOnlineModal(false);
      await setupPeerSession(room.id, false);
      driftAudio.playCountdown(soundEnabled, 3);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Unable to join racing room.');
    } finally {
      setOnlineJoining(false);
    }
  };

  // Sync Auto-Gas for Touch Mode
  useEffect(() => {
    if (touchMode && autoGas && phase === 'running') {
      inputRef.current.throttle = !inputRef.current.brake;
    } else if (!manualGasActiveRef.current) {
      inputRef.current.throttle = false;
    }
  }, [touchMode, autoGas, phase]);

  // Reset transient inputs when leaving running phase
  useEffect(() => {
    if (phase !== 'running') {
      inputRef.current.steerAxis = 0;
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.brake = false;
      inputRef.current.handbrake = false;
      inputRef.current.nitro = false;
      inputRef.current.throttle = false;
      manualGasActiveRef.current = false;
      steerPointerIdRef.current = null;
      setSteerKnobVisual(0);
    }
  }, [phase]);

  // Keyboard Driving Controls
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        manualGasActiveRef.current = true;
        inputRef.current.throttle = true;
      } else if (k === 's' || e.key === 'ArrowDown') {
        inputRef.current.brake = true;
        if (touchMode && autoGas) inputRef.current.throttle = false;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        inputRef.current.left = true;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        inputRef.current.right = true;
      } else if (k === ' ') {
        e.preventDefault();
        inputRef.current.handbrake = true;
      } else if (k === 'shift') {
        inputRef.current.nitro = true;
      } else if (k === 'v') {
        setCameraMode((prev) =>
          prev === 'chase'
            ? 'cockpit'
            : prev === 'cockpit'
              ? 'drift'
              : prev === 'drift'
                ? 'hood'
                : 'chase'
        );
      } else if (k === 'r' && phase === 'running') {
        setRunNonce((n) => n + 1);
      } else if (k === 'escape' && phase === 'running') {
        setPhase('paused');
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') {
        manualGasActiveRef.current = false;
        inputRef.current.throttle = touchMode && autoGas && phase === 'running' && !inputRef.current.brake;
      } else if (k === 's' || e.key === 'ArrowDown') {
        inputRef.current.brake = false;
        if (touchMode && autoGas && phase === 'running') inputRef.current.throttle = true;
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        inputRef.current.left = false;
      } else if (k === 'd' || e.key === 'ArrowRight') {
        inputRef.current.right = false;
      } else if (k === ' ') {
        inputRef.current.handbrake = false;
      } else if (k === 'shift') {
        inputRef.current.nitro = false;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [autoGas, phase, touchMode]);

  const startRace = useCallback(() => {
    driftAudio.unlock(soundEnabled);
    setSummary(null);
    let nextTrackId = trackId;
    if (gameMode === 'championship') {
      const cupTracks = pickCupTracks(trackId);
      nextTrackId = cupTracks[0];
      setTrackId(nextTrackId);
      setCupState({
        active: true,
        round: 0,
        trackIds: cupTracks,
        standings: [],
      });
    } else {
      setCupState(null);
    }
    const nextRec = progress.records[nextTrackId];
    setHud({ ...INITIAL_HUD, bestLapMs: nextRec?.bestLapMs ?? 0 });
    inputRef.current.steerAxis = 0;
    setSteerKnobVisual(0);
    setRunNonce((n) => n + 1);
    setPhase('running');
  }, [gameMode, progress.records, soundEnabled, trackId]);

  const startNextCupRace = useCallback(() => {
    if (!cupState || !cupState.active || cupState.round >= 2) return;
    driftAudio.unlock(soundEnabled);
    const nextRound = cupState.round + 1;
    const nextTrackId = cupState.trackIds[nextRound] ?? trackId;
    setTrackId(nextTrackId);
    setCupState((prev) => (prev ? { ...prev, round: nextRound } : null));
    setSummary(null);
    const nextRec = progress.records[nextTrackId];
    setHud({ ...INITIAL_HUD, bestLapMs: nextRec?.bestLapMs ?? 0 });
    inputRef.current.steerAxis = 0;
    setSteerKnobVisual(0);
    setRunNonce((n) => n + 1);
    setPhase('running');
  }, [cupState, progress.records, soundEnabled, trackId]);

  const handleRaceFinished = useCallback(
    (result: {
      totalRaceMs: number;
      bestLapMs: number;
      driftScore: number;
      position: number;
      totalCars: number;
      standings: DriftStandingEntry[];
      ghostSamples: DriftGhostSample[];
      playerEliminated?: boolean;
      pitStopsMade: number;
    }) => {
      let wonCup = false;
      if (gameMode === 'championship' && cupState && cupState.active) {
        const ptsMap = new Map<string, CupStandingDriver>();
        for (const prevDriver of cupState.standings) {
          ptsMap.set(prevDriver.id, { ...prevDriver });
        }
        result.standings.forEach((st, idx) => {
          const racePts = CUP_POINTS_TABLE[idx] ?? 8;
          const existing = ptsMap.get(st.id);
          if (existing) {
            existing.points += racePts;
          } else {
            ptsMap.set(st.id, {
              id: st.id,
              name: st.name,
              color: st.color,
              isPlayer: st.isPlayer,
              points: racePts,
            });
          }
        });
        const sortedCup = Array.from(ptsMap.values()).sort((a, b) => b.points - a.points);
        wonCup = cupState.round >= 2 && Boolean(sortedCup[0]?.isPlayer);
        setCupState((prev) => (prev ? { ...prev, standings: sortedCup } : null));
      }

      const saved = recordDriftRunResult({
        trackId,
        totalRaceMs: result.playerEliminated ? 0 : result.totalRaceMs,
        bestLapMs: result.bestLapMs,
        driftScore: result.driftScore,
        ghostSamples: result.ghostSamples,
        wonChampionship: wonCup,
      });
      setProgress(saved.progress);
      const podiumBonus = result.playerEliminated
        ? 0
        : result.position === 1
          ? 30
          : result.position === 2
            ? 20
            : result.position === 3
              ? 10
              : 0;
      const cupBonus = wonCup ? 60 : 0;
      const xpEarned = 30 + podiumBonus + cupBonus + Math.min(45, Math.floor(result.driftScore / 250));
      recordDailyProgress({
        addDriftRaces: 1,
        driftScore: result.driftScore,
        bonusXp: xpEarned,
      });
      onStatsChange?.();
      setSummary({
        trackId,
        gameMode,
        carClass,
        totalRaceMs: result.totalRaceMs,
        bestLapMs: result.bestLapMs,
        driftScore: result.driftScore,
        position: result.position,
        totalCars: result.totalCars,
        standings: result.standings,
        isNewBestRace: saved.isNewBestRace,
        isNewBestLap: saved.isNewBestLap,
        playerEliminated: result.playerEliminated,
        pitStopsMade: result.pitStopsMade,
        xpEarned,
      });
      setPhase('finished');
    },
    [carClass, cupState, gameMode, onStatsChange, trackId]
  );

  const cycleCamera = () => {
    setCameraMode((prev) =>
      prev === 'chase'
        ? 'cockpit'
        : prev === 'cockpit'
          ? 'drift'
          : prev === 'drift'
            ? 'hood'
            : 'chase'
    );
  };

  const cameraLabel =
    cameraMode === 'cockpit'
      ? '1st Person'
      : cameraMode === 'chase'
        ? 'Chase'
        : cameraMode === 'drift'
          ? 'Wide'
          : 'Hood';

  // Multi-touch safe Analog Steering Pad handlers
  const updateAnalogSteer = (el: HTMLDivElement, clientX: number) => {
    const rect = el.getBoundingClientRect();
    const halfW = Math.max(24, rect.width * 0.42);
    const dx = clientX - (rect.left + rect.width * 0.5);
    // Dragging left (dx < 0) => steerAxis > 0 (+1 = left); dragging right (dx > 0) => steerAxis < 0 (-1 = right)
    const axis = Math.max(-1, Math.min(1, -dx / halfW));
    inputRef.current.steerAxis = axis;
    setSteerKnobVisual(-axis);
  };

  const handleSteerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    driftAudio.unlock(soundEnabled);
    if (steerPointerIdRef.current !== null) return;
    steerPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    triggerHaptic(8);
    updateAnalogSteer(e.currentTarget, e.clientX);
  };

  const handleSteerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    updateAnalogSteer(e.currentTarget, e.clientX);
  };

  const handleSteerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    steerPointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
    inputRef.current.steerAxis = 0;
    setSteerKnobVisual(0);
  };

  const handleTouchButtonDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: 'handbrake' | 'nitro' | 'brake' | 'throttle' | 'left' | 'right'
  ) => {
    e.preventDefault();
    driftAudio.unlock(soundEnabled);
    e.currentTarget.setPointerCapture(e.pointerId);
    triggerHaptic(10);
    if (action === 'throttle') {
      manualGasActiveRef.current = true;
      inputRef.current.throttle = true;
    } else if (action === 'brake') {
      inputRef.current.brake = true;
      if (autoGas) inputRef.current.throttle = false;
    } else {
      inputRef.current[action] = true;
    }
  };

  const handleTouchButtonUp = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: 'handbrake' | 'nitro' | 'brake' | 'throttle' | 'left' | 'right'
  ) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (action === 'throttle') {
      manualGasActiveRef.current = false;
      inputRef.current.throttle = touchMode && autoGas && phase === 'running' && !inputRef.current.brake;
    } else if (action === 'brake') {
      inputRef.current.brake = false;
      if (touchMode && autoGas && phase === 'running') {
        inputRef.current.throttle = true;
      }
    } else {
      inputRef.current[action] = false;
    }
  };

  const positionColorClass =
    hud.position === 1
      ? 'bg-amber-400 text-stone-950'
      : hud.position === 2
        ? 'bg-emerald-500 text-stone-950'
        : hud.position === 3
          ? 'bg-sky-400 text-stone-950'
          : 'bg-stone-700 text-white';

  const calloutStyle =
    hud.calloutTone === 'apex'
      ? 'border-amber-400/70 text-amber-300'
      : hud.calloutTone === 'nitro'
        ? 'border-sky-400/70 text-sky-300'
        : hud.calloutTone === 'draft'
          ? 'border-cyan-400/70 text-cyan-300'
          : hud.calloutTone === 'pass'
            ? 'border-emerald-400/70 text-emerald-300'
            : 'border-white/40 text-white';

  return (
    <div
      ref={driftFullscreenRef}
      className={`${
        isFullscreen
          ? 'bg-stone-950 p-3 sm:p-5 h-[100dvh] flex flex-col justify-between overflow-y-auto space-y-3'
          : 'space-y-2.5'
      }`}
    >
      {/* Header Telemetry Bar */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2 sm:px-5 sm:py-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              {onBackToHub && !isFullscreen && (
                <>
                  <button
                    type="button"
                    onClick={onBackToHub}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>All Games</span>
                  </button>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>3D GT Circuit Racing</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeTrack.name} · Best Lap {formatRaceMs(trackRecord?.bestLapMs ?? 0)}
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
              Apex GT Racing 3D
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cycleCamera}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{cameraLabel} (V)</span>
            </button>

            <button
              type="button"
              onClick={() => setTouchMode((t) => !t)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                touchMode
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                  : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Touch Controls</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOnlineModal(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeOnlineRoom
                  ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                  : 'border-sky-600/50 bg-sky-950/30 text-sky-300 hover:bg-sky-900/40'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{activeOnlineRoom ? `Online Room (${activeOnlineRoom.id})` : 'Online Lobbies'}</span>
            </button>

            <button
              type="button"
              onClick={() => setControlsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Customize Touch</span>
            </button>

            {touchMode && (
              <button
                type="button"
                onClick={() => setAutoGas((a) => !a)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  autoGas
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
                    : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                }`}
              >
                <span>Auto-Gas {autoGas ? 'ON' : 'OFF'}</span>
              </button>
            )}

            {phase === 'running' && (
              <>
                <button
                  type="button"
                  onClick={() => setPhase('paused')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={startRace}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main 3D Stage (viewport-fitted so top HUD & controls never clip on tablets/laptops) */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-stone-300 dark:border-stone-800 bg-stone-950 shadow-sm touch-none select-none ${
          isFullscreen
            ? 'flex-1 min-h-[380px]'
            : 'h-[calc(100dvh-165px)] sm:h-[calc(100dvh-195px)] min-h-[380px] max-h-[720px]'
        }`}
      >
        {/* Dedicated Empty WebGL Mount */}
        <DriftViewport
          trackId={trackId}
          liveryId={liveryId}
          carClass={carClass}
          gameMode={gameMode}
          aiDifficulty={aiDifficulty}
          weather={weather}
          timeOfDay={timeOfDay}
          steerSensitivity={touchConfig.steerSensitivity}
          phase={phase}
          cameraMode={cameraMode}
          runNonce={runNonce}
          soundEnabled={soundEnabled}
          bestGhost={trackRecord?.bestGhost ?? []}
          bestLapMs={trackRecord?.bestLapMs ?? 0}
          inputRef={inputRef}
          onHudUpdate={setHud}
          onRaceFinished={handleRaceFinished}
          isMultiplayer={gameMode === 'multiplayer'}
          multiplayerLaps={multiplayerLaps}
          onlinePeerProfile={onlinePeerProfile}
          onlinePeerPacketRef={onlinePeerPacketRef}
          onSendPeerTelemetry={handleSendPeerTelemetry}
        />

        {/* Live Telemetry Overlay (only when running) */}
        {phase === 'running' && (
          <>
            {/* Top-Left: Position Badge, Lap, Timers & Live Battle Standings */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1 rounded-xl bg-stone-950/88 border border-white/15 px-3 py-2 text-white">
              <div className="flex items-center gap-2.5">
                {gameMode !== 'time-attack' && (
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-black tabular-nums ${positionColorClass}`}
                  >
                    P{hud.position}/{hud.totalCars}
                  </span>
                )}
                <div className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                  <Flag className="w-3.5 h-3.5" />
                  <span>
                    LAP {hud.lap}/{hud.totalLaps}
                  </span>
                </div>
                <span className="font-mono text-xs text-stone-300 tabular-nums">
                  {formatRaceMs(hud.totalRaceMs)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-stone-300">
                <span className="rounded bg-stone-800 px-1.5 py-0.5 text-sky-300 font-bold">
                  {activeCarClass.name}
                </span>
                {gameMode === 'championship' && cupState?.active && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300 font-bold">
                    GP CUP R{cupState.round + 1}/3
                  </span>
                )}
                {gameMode === 'elimination' && (
                  <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-rose-300 font-bold">
                    ELIMINATION
                  </span>
                )}
                {gameMode === 'time-attack' && (
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-300 font-bold">
                    TIME ATTACK
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-stone-400 tabular-nums">
                <span>Lap: {formatRaceMs(hud.currentLapMs)}</span>
                <span>Best: {formatRaceMs(hud.bestLapMs || trackRecord?.bestLapMs || 0)}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-amber-400 font-bold tabular-nums">
                <span>Race Pts: {hud.bankedDriftScore.toLocaleString()}</span>
                {hud.offTrack && (
                  <span className="rounded bg-rose-600/90 px-1.5 py-0.5 text-[9px] text-white font-black">
                    OFF TRACK
                  </span>
                )}
              </div>
              {hud.standings.length > 0 && gameMode !== 'time-attack' && (
                <div className="hidden sm:flex flex-col gap-0.5 mt-1 pt-1 border-t border-white/10 text-[10px] font-mono tabular-nums">
                  {hud.standings.map((st) => (
                    <div
                      key={st.id}
                      className={`flex items-center justify-between gap-4 ${
                        st.eliminated
                          ? 'text-stone-500 line-through'
                          : st.isPlayer
                            ? 'text-emerald-300 font-bold'
                            : 'text-stone-300'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="w-4 text-stone-400">
                          {st.eliminated ? 'OUT' : `P${st.position}`}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="truncate">{st.name}</span>
                      </span>
                      <span className="text-stone-400 shrink-0">
                        {st.eliminated ? 'KO' : st.position === 1 ? 'LEAD' : `+${st.gapSec.toFixed(1)}s`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top-Right: Circuit Minimap SVG with AI Rivals & Ghost */}
            <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-stone-950/88 border border-white/15 p-2">
              <svg viewBox="0 0 100 100" className="h-16 w-16 sm:h-24 sm:w-24">
                <path
                  d={minimapPath.d}
                  fill="none"
                  stroke="#475569"
                  strokeWidth="6"
                  strokeLinejoin="round"
                />
                <path
                  d={minimapPath.d}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {hud.rivals.map((rv, idx) => (
                  <circle
                    key={idx}
                    cx={minimapPath.mapX(rv.x)}
                    cy={minimapPath.mapZ(rv.z)}
                    r="3.1"
                    fill={rv.color}
                    stroke="#0F172A"
                    strokeWidth="0.9"
                  />
                ))}
                {hud.ghostX !== null && hud.ghostZ !== null && (
                  <circle
                    cx={minimapPath.mapX(hud.ghostX)}
                    cy={minimapPath.mapZ(hud.ghostZ)}
                    r="3.2"
                    fill="#38BDF8"
                  />
                )}
                <circle
                  cx={minimapPath.mapX(hud.playerX)}
                  cy={minimapPath.mapZ(hud.playerZ)}
                  r="4.2"
                  fill="#10B981"
                  stroke="#FFFFFF"
                  strokeWidth="1.3"
                />
              </svg>
            </div>

            {/* Top-Center: 5-Light GT3 Starting Gantry Countdown, Action Callouts & Drift Combo */}
            {hud.countdownSec > 0 || hud.countdownGo ? (
              <div className="pointer-events-none absolute inset-x-0 top-16 sm:top-20 flex justify-center px-3">
                <div
                  className={`rounded-2xl bg-stone-950/92 border px-6 py-3.5 text-center shadow-2xl ${
                    hud.countdownGo ? 'border-emerald-400/80' : 'border-white/20'
                  }`}
                >
                  {/* 5 Motorsport Signal Light Pods */}
                  <div className="flex items-center justify-center gap-2.5 mb-2.5">
                    {[0, 1, 2, 3, 4].map((idx) => {
                      const litRedCount =
                        hud.countdownSec === 3 ? 2 : hud.countdownSec === 2 ? 4 : hud.countdownSec === 1 ? 5 : 0;
                      const isGreen = hud.countdownGo;
                      const isRed = hud.countdownSec > 0 && idx < litRedCount;
                      return (
                        <div
                          key={idx}
                          className="h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-stone-900 border border-stone-700 p-1 flex items-center justify-center"
                        >
                          <div
                            className={`h-full w-full rounded-full transition-colors duration-100 ${
                              isGreen
                                ? 'bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.95)]'
                                : isRed
                                  ? 'bg-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.9)]'
                                  : 'bg-stone-800'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {hud.countdownGo ? (
                    <>
                      <div className="font-mono text-4xl sm:text-5xl font-black tracking-tight text-emerald-400">
                        GO!
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-widest text-emerald-200/90">
                        Lights Out
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-mono text-4xl sm:text-5xl font-black text-white tabular-nums">
                        {hud.countdownSec}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-stone-300">
                        {hud.countdownSec === 3
                          ? 'On the Grid · Hold Gas to Rev'
                          : hud.countdownSec === 2
                            ? 'Hold Steady'
                            : 'Ready to Launch'}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-1.5">
                {hud.calloutText && (
                  <div
                    key={hud.calloutNonce}
                    className={`rounded-lg bg-stone-950/90 border px-3.5 py-1 text-xs font-black tracking-wide uppercase ${calloutStyle}`}
                  >
                    {hud.calloutText}
                  </div>
                )}

                {(hud.isDrifting || hud.activeDriftPts > 0) && (
                  <div className="rounded-xl bg-stone-950/88 border border-amber-400/60 px-4 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-amber-400 font-mono text-sm font-black tabular-nums">
                      <Flame className="w-4 h-4" />
                      <span>SLIDE +{hud.activeDriftPts.toLocaleString()}</span>
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs">
                        ×{hud.driftMultiplier}
                      </span>
                      {hud.inApexZone && (
                        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] text-stone-950 font-black">
                          APEX ×2
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {gameMode === 'elimination' && hud.eliminationCountdownSec > 0 && (
                  <div
                    className={`rounded-lg bg-stone-950/92 border px-3 py-1 text-xs font-mono font-black tabular-nums ${
                      hud.eliminationCountdownSec <= 5
                        ? 'border-rose-500 text-rose-300'
                        : 'border-amber-400/50 text-amber-300'
                    }`}
                  >
                    KNOCKOUT IN {hud.eliminationCountdownSec}s
                  </div>
                )}

                {(hud.inPitLane || hud.pitProgressPct > 0) && (
                  <div className="rounded-lg bg-stone-950/92 border border-emerald-400/70 px-3.5 py-1.5 min-w-[190px]">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-emerald-300 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Wrench className="w-3 h-3" />
                        <span>PIT SERVICE</span>
                      </span>
                      <span>{hud.pitProgressPct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-75"
                        style={{ width: `${hud.pitProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {hud.drsActive ? (
                  <div className="inline-flex items-center gap-1 rounded-md bg-stone-950/92 border border-cyan-400 px-3 py-0.5 text-[11px] font-black text-cyan-300">
                    <Wind className="w-3.5 h-3.5" />
                    <span>DRS OVERDRIVE +24%</span>
                  </div>
                ) : hud.slipstreamPct > 8 ? (
                  <div className="rounded-md bg-stone-950/90 border border-cyan-400/50 px-3 py-1 min-w-[160px]">
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold text-cyan-300 mb-0.5">
                      <span>SLIPSTREAM → DRS</span>
                      <span>{hud.slipstreamPct}%</span>
                    </div>
                    <div className="h-1 w-full rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-[width] duration-75"
                        style={{ width: `${hud.slipstreamPct}%` }}
                      />
                    </div>
                  </div>
                ) : hud.isDrafting ? (
                  <div className="inline-flex items-center gap-1 rounded-md bg-stone-950/88 border border-cyan-400/50 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
                    <Wind className="w-3.5 h-3.5" />
                    <span>SLIPSTREAM +14%</span>
                  </div>
                ) : null}
              </div>
            )}

            {/* Digital Speedometer, Nitro, Tire Wear & Aero Health */}
            <div
              className={`pointer-events-none absolute left-2.5 sm:left-3 rounded-xl bg-stone-950/88 border border-white/15 px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-white min-w-[144px] sm:min-w-[178px] space-y-1 sm:space-y-1.5 ${
                touchMode ? 'bottom-[138px] sm:bottom-[152px]' : 'bottom-3'
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <span className="font-mono text-2xl font-black tabular-nums">
                    {hud.speedKmh}
                  </span>
                  <span className="ml-1 text-[10px] font-semibold text-stone-400">KM/H</span>
                </div>
                <span className="font-mono text-xs font-bold text-amber-400">
                  G{hud.gear}
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-xs bg-stone-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
                  />
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-sky-400">
                  <Zap className="w-3 h-3 shrink-0" />
                  <div className="h-1.5 flex-1 rounded-xs bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-[width] duration-75"
                      style={{ width: `${hud.nitroPct}%` }}
                    />
                  </div>
                  <span className="tabular-nums">{hud.nitroPct}%</span>
                </div>

                {/* Tire Grip & Aero Integrity (visit Pit Lane shoulder beside gantry to service) */}
                <div className="grid grid-cols-2 gap-2 pt-0.5 text-[9px] font-mono tabular-nums">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-stone-300">
                      <span>TIRES</span>
                      <span
                        className={
                          hud.tireWearPct < 45
                            ? 'text-rose-400 font-bold'
                            : hud.tireWearPct < 70
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                        }
                      >
                        {hud.tireWearPct}%
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-150 ${
                          hud.tireWearPct < 45
                            ? 'bg-rose-500'
                            : hud.tireWearPct < 70
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{ width: `${hud.tireWearPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-stone-300">
                      <span className="inline-flex items-center gap-0.5">
                        <Shield className="w-2.5 h-2.5" />
                        <span>AERO</span>
                      </span>
                      <span
                        className={
                          hud.aeroHealthPct < 55
                            ? 'text-rose-400 font-bold'
                            : hud.aeroHealthPct < 80
                              ? 'text-amber-300'
                              : 'text-sky-300'
                        }
                      >
                        {hud.aeroHealthPct}%
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-xs bg-stone-800 overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-150 ${
                          hud.aeroHealthPct < 55
                            ? 'bg-rose-500'
                            : hud.aeroHealthPct < 80
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                        style={{ width: `${hud.aeroHealthPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom-Right Key Hints (Desktop) */}
            {!touchMode && (
              <div className="pointer-events-none hidden sm:flex absolute bottom-3 right-3 items-center gap-3 rounded-xl bg-stone-950/85 border border-white/15 px-3 py-2 text-[11px] font-mono text-stone-300">
                <span>WASD / Arrows: Drive</span>
                <span>Space: Handbrake</span>
                <span>Shift: Nitro</span>
                <span>R: Reset</span>
              </div>
            )}

            {/* Customizable Multi-Touch Mobile Controls Overlay */}
            {touchMode && (
              <div
                className={`absolute inset-x-2.5 sm:inset-x-3 bottom-2.5 sm:bottom-3 flex items-end justify-between gap-2 pointer-events-none touch-none select-none ${
                  touchConfig.swapSides ? 'flex-row-reverse' : 'flex-row'
                }`}
                style={{ opacity: touchConfig.opacity }}
              >
                {/* Steering Pad / Buttons */}
                <div
                  className="pointer-events-auto flex flex-col gap-1.5"
                  style={{
                    transform: `scale(${touchConfig.scale})`,
                    transformOrigin: touchConfig.swapSides ? 'bottom right' : 'bottom left',
                  }}
                >
                  {touchConfig.steerMode === 'buttons' ? (
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onPointerDown={(e) => handleTouchButtonDown(e, 'left')}
                        onPointerUp={(e) => handleTouchButtonUp(e, 'left')}
                        onPointerCancel={(e) => handleTouchButtonUp(e, 'left')}
                        aria-label="Steer left"
                        className="h-16 w-[68px] sm:h-20 sm:w-24 rounded-2xl bg-stone-950/90 border-2 border-white/25 text-white font-black text-lg active:scale-95 active:border-emerald-400 touch-none select-none flex items-center justify-center"
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => handleTouchButtonDown(e, 'right')}
                        onPointerUp={(e) => handleTouchButtonUp(e, 'right')}
                        onPointerCancel={(e) => handleTouchButtonUp(e, 'right')}
                        aria-label="Steer right"
                        className="h-16 w-[68px] sm:h-20 sm:w-24 rounded-2xl bg-stone-950/90 border-2 border-white/25 text-white font-black text-lg active:scale-95 active:border-emerald-400 touch-none select-none flex items-center justify-center"
                      >
                        ▶
                      </button>
                    </div>
                  ) : (
                    <div
                      onPointerDown={handleSteerDown}
                      onPointerMove={handleSteerMove}
                      onPointerUp={handleSteerEnd}
                      onPointerCancel={handleSteerEnd}
                      className="relative h-20 w-[152px] sm:h-24 sm:w-56 rounded-2xl bg-stone-950/88 border-2 border-white/25 touch-none select-none flex items-center justify-between px-3 sm:px-4 overflow-hidden"
                      aria-label="Analog steering wheel slider"
                    >
                      {/* Center tick & track */}
                      <div className="absolute inset-x-4 sm:inset-x-5 top-1/2 -translate-y-1/2 h-2 rounded-full bg-stone-800 border border-white/10" />
                      <div className="absolute left-1/2 top-3.5 bottom-3.5 sm:top-4 sm:bottom-4 w-0.5 -translate-x-1/2 bg-white/20" />

                      {/* Directional Left/Right indicators */}
                      <span
                        className={`relative z-10 font-black text-sm sm:text-base transition-colors ${
                          steerKnobVisual < -0.15 ? 'text-emerald-400' : 'text-stone-400'
                        }`}
                      >
                        ◀
                      </span>
                      <span
                        className={`relative z-10 font-black text-sm sm:text-base transition-colors ${
                          steerKnobVisual > 0.15 ? 'text-emerald-400' : 'text-stone-400'
                        }`}
                      >
                        ▶
                      </span>

                      {/* Analog Steering Thumb Puck (Proportional to track width) */}
                      <div
                        className="pointer-events-none absolute top-1/2 h-12 w-12 sm:h-14 sm:w-14 -mt-6 sm:-mt-7 -ml-6 sm:-ml-7 rounded-full bg-emerald-500/95 border-2 border-white shadow-lg flex items-center justify-center text-stone-950 font-black text-[9px] sm:text-[10px] tracking-wider"
                        style={{
                          left: `${50 + steerKnobVisual * 32}%`,
                        }}
                      >
                        STEER
                      </div>
                    </div>
                  )}
                </div>

                {/* Pedals & Quick Utility Cluster */}
                <div
                  className={`pointer-events-auto flex flex-col gap-1.5 sm:gap-2 ${
                    touchConfig.swapSides ? 'items-start' : 'items-end'
                  }`}
                  style={{
                    transform: `scale(${touchConfig.scale})`,
                    transformOrigin: touchConfig.swapSides ? 'bottom left' : 'bottom right',
                  }}
                >
                  {/* Quick Utility Row (>=44px touch targets) */}
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={cycleCamera}
                      aria-label="Cycle Camera"
                      className="h-11 px-2 sm:px-2.5 rounded-xl border border-white/20 bg-stone-950/88 text-[11px] font-bold text-emerald-300 flex items-center gap-1 touch-none select-none active:bg-stone-800 whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span className="hidden xs:inline sm:inline">{cameraLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoGas((a) => !a)}
                      className={`h-11 px-2 sm:px-2.5 rounded-xl border text-[10px] sm:text-[11px] font-bold touch-none select-none whitespace-nowrap ${
                        autoGas
                          ? 'bg-sky-950/90 border-sky-400/60 text-sky-300'
                          : 'bg-stone-950/88 border-white/20 text-stone-300'
                      }`}
                    >
                      {autoGas ? 'AUTO' : 'MANUAL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setControlsModalOpen(true)}
                      aria-label="Customize touch controls"
                      className="h-11 w-11 rounded-xl bg-stone-950/88 border border-white/20 text-stone-200 flex items-center justify-center touch-none select-none active:bg-stone-800"
                    >
                      <Sliders className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={startRace}
                      aria-label="Restart race"
                      className="h-11 w-11 rounded-xl bg-stone-950/88 border border-white/20 text-stone-200 flex items-center justify-center touch-none select-none active:bg-stone-800"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Primary Action Pedals (2-row compact grid on narrow phones, horizontal arc on sm+) */}
                  <div className="grid grid-cols-2 sm:flex sm:items-end gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onPointerDown={(e) => handleTouchButtonDown(e, 'brake')}
                      onPointerUp={(e) => handleTouchButtonUp(e, 'brake')}
                      onPointerCancel={(e) => handleTouchButtonUp(e, 'brake')}
                      className="h-12 sm:h-14 min-w-[68px] sm:min-w-[64px] px-2.5 sm:px-3 rounded-xl bg-rose-700/90 border-2 border-white/25 text-white font-black text-[11px] sm:text-xs active:scale-95 touch-none select-none"
                    >
                      BRAKE
                    </button>

                    <button
                      type="button"
                      onPointerDown={(e) => handleTouchButtonDown(e, 'handbrake')}
                      onPointerUp={(e) => handleTouchButtonUp(e, 'handbrake')}
                      onPointerCancel={(e) => handleTouchButtonUp(e, 'handbrake')}
                      className="h-12 sm:h-16 min-w-[68px] sm:min-w-[74px] px-2.5 sm:px-3.5 rounded-xl bg-amber-600/95 border-2 border-white/30 text-white font-black text-[11px] sm:text-xs active:scale-95 touch-none select-none flex items-center sm:flex-col justify-center gap-1 sm:gap-0.5"
                    >
                      <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>SLIDE</span>
                    </button>

                    <button
                      type="button"
                      onPointerDown={(e) => handleTouchButtonDown(e, 'nitro')}
                      onPointerUp={(e) => handleTouchButtonUp(e, 'nitro')}
                      onPointerCancel={(e) => handleTouchButtonUp(e, 'nitro')}
                      className={`relative overflow-hidden h-12 sm:h-16 min-w-[68px] sm:min-w-[74px] px-2.5 sm:px-3.5 rounded-xl bg-sky-700/95 border-2 border-white/30 text-white font-black text-[11px] sm:text-xs active:scale-95 touch-none select-none flex items-center sm:flex-col justify-center gap-1 sm:gap-0.5 ${
                        autoGas ? 'col-span-2 sm:col-span-1' : ''
                      }`}
                    >
                      <span
                        className="absolute inset-x-0 bottom-0 bg-sky-400/35 pointer-events-none"
                        style={{ height: `${hud.nitroPct}%` }}
                      />
                      <Zap className="relative z-10 w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="relative z-10">NITRO</span>
                    </button>

                    {!autoGas && (
                      <button
                        type="button"
                        onPointerDown={(e) => handleTouchButtonDown(e, 'throttle')}
                        onPointerUp={(e) => handleTouchButtonUp(e, 'throttle')}
                        onPointerCancel={(e) => handleTouchButtonUp(e, 'throttle')}
                        className="h-12 sm:h-20 min-w-[68px] sm:min-w-[72px] px-3 sm:px-4 rounded-xl bg-emerald-600/95 border-2 border-white/35 text-white font-black text-[11px] sm:text-xs active:scale-95 touch-none select-none"
                      >
                        GAS
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Ready / Circuit Garage Overlay */}
        {phase === 'ready' && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/82 p-3 sm:p-4 overflow-y-auto">
            <div className="w-full max-w-4xl max-h-full overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-4 sm:p-5 text-white space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <Gauge className="w-4 h-4" />
                    <span>{DRIFT_TRACKS.length} Circuits · Tactical AI Rivals · 1st-Person Cockpit</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
                    Select Circuit &amp; GT3 Supercar
                  </h2>
                </div>
                {trackRecord && trackRecord.bestRaceMs > 0 && (
                  <div className="rounded-lg border border-stone-700 bg-stone-800 px-3 py-1.5 text-right text-xs shrink-0">
                    <div className="text-[10px] text-stone-400">Track Record</div>
                    <div className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatRaceMs(trackRecord.bestRaceMs)}
                    </div>
                  </div>
                )}
              </div>

              {/* 8 Realistic Track Selection Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {DRIFT_TRACKS.map((tr) => {
                  const active = tr.id === trackId;
                  const rec = progress.records[tr.id];
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        setTrackId(tr.id);
                        setProgress(saveDriftSelection({ selectedTrackId: tr.id }));
                      }}
                      className={`flex flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-500 bg-emerald-950/55'
                          : 'border-stone-700 bg-stone-800/65 hover:bg-stone-800'
                      }`}
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-white truncate">{tr.name}</span>
                          <span className="font-mono text-[10px] text-amber-400 shrink-0">
                            {tr.difficulty}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-sky-300/90 font-medium">
                          <span>{tr.location}</span>
                          {tr.wetRoad && (
                            <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-300">WET</span>
                          )}
                        </div>
                        <p className="mt-1 text-[10px] text-stone-400 leading-snug line-clamp-2">
                          {tr.tagline}
                        </p>
                      </div>
                      <div className="mt-2 pt-1.5 border-t border-stone-700/70 w-full flex items-center justify-between text-[10px] font-mono text-stone-300 tabular-nums">
                        <span>Best Lap</span>
                        <span>{formatRaceMs(rec?.bestLapMs ?? 0)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Race Format & Car Class Spec Selectors */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-stone-300">
                    <span>Race Format</span>
                    {(progress.championshipWins ?? 0) > 0 && (
                      <span className="font-mono text-[10px] text-amber-400 font-bold">
                        {progress.championshipWins} GP Cup{(progress.championshipWins ?? 0) > 1 ? 's' : ''} Won
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                    {([
                      { id: 'race', label: 'Circuit Race', sub: 'Grid vs 3 AI' },
                      { id: 'championship', label: '3-Race GP Cup', sub: 'Points Series' },
                      { id: 'elimination', label: 'Elimination', sub: '22s Knockout' },
                      { id: 'time-attack', label: 'Time Attack', sub: 'Solo vs Ghost' },
                      { id: 'multiplayer', label: 'Online P2P 1v1', sub: 'WebRTC Room' },
                    ] as const).map((gm) => (
                      <button
                        key={gm.id}
                        type="button"
                        onClick={() => {
                          if (gm.id === 'multiplayer') {
                            setShowOnlineModal(true);
                          } else {
                            setGameMode(gm.id);
                            setProgress(saveDriftSelection({ selectedGameMode: gm.id }));
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          gameMode === gm.id
                            ? 'border-emerald-500 bg-emerald-950/55 text-white'
                            : 'border-stone-700 bg-stone-800/65 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{gm.label}</div>
                        <div className="text-[9px] text-stone-400 truncate">{gm.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Vehicle Class</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {DRIFT_CAR_CLASSES.map((cc) => (
                      <button
                        key={cc.id}
                        type="button"
                        onClick={() => {
                          setCarClass(cc.id);
                          setProgress(saveDriftSelection({ selectedCarClass: cc.id }));
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          carClass === cc.id
                            ? 'border-sky-400 bg-sky-950/55 text-white'
                            : 'border-stone-700 bg-stone-800/65 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{cc.name}</div>
                        <div className="text-[9px] text-stone-400 line-clamp-1">{cc.tagline}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Car Livery Swatches + AI Pace + Camera */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-stone-300">Team Livery</div>
                    <div className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                      {arcadeState.xp.toLocaleString()} XP available
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DRIFT_LIVERIES.map((liv) => {
                      const active = liv.id === liveryId;
                      const unlocked = isItemUnlocked(arcadeState, 'drift-livery', liv.id);
                      const shopItem = ARCADE_UNLOCKABLES.find(
                        (u) => u.category === 'drift-livery' && u.targetId === liv.id
                      );
                      return (
                        <button
                          key={liv.id}
                          type="button"
                          onClick={() => {
                            if (unlocked) {
                              setLiveryId(liv.id);
                              setProgress(saveDriftSelection({ selectedLiveryId: liv.id }));
                              setLiveryNotice('');
                              return;
                            }
                            if (shopItem) {
                              const res = unlockArcadeItem(shopItem.id);
                              setArcadeState(res.state);
                              if (res.ok) {
                                setLiveryId(liv.id);
                                setProgress(saveDriftSelection({ selectedLiveryId: liv.id }));
                                setLiveryNotice(`Unlocked & equipped ${liv.name}!`);
                                onStatsChange?.();
                              } else {
                                setLiveryNotice(
                                  `Need ${shopItem.costXp.toLocaleString()} XP to unlock ${liv.name} (you have ${res.state.xp.toLocaleString()} XP).`
                                );
                              }
                            }
                          }}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-emerald-500 bg-emerald-950/40 text-white'
                              : unlocked
                              ? 'border-stone-700 bg-stone-800/60 text-stone-300 hover:bg-stone-800'
                              : 'border-amber-500/35 bg-stone-800/45 text-stone-300 hover:border-amber-400/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-white/25 shrink-0"
                              style={{ backgroundColor: liv.bodyHex }}
                            />
                            <span className="truncate">{liv.name}</span>
                          </div>
                          {!unlocked && shopItem && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                              <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                              {shopItem.costXp}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {liveryNotice && (
                    <div className="text-[11px] font-medium text-amber-300">
                      {liveryNotice}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 shrink-0">
                  <div className="text-xs font-semibold text-stone-300">AI Rivals Pace</div>
                  <div className="flex items-center gap-1.5">
                    {([
                      { id: 'club', label: 'Club' },
                      { id: 'pro', label: 'GT Pro' },
                      { id: 'legend', label: 'Legend' },
                    ] as const).map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          setAiDifficulty(tier.id);
                          setProgress(saveDriftSelection({ selectedAiDifficulty: tier.id }));
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          aiDifficulty === tier.id
                            ? 'border-amber-400 bg-amber-950/50 text-amber-300'
                            : 'border-stone-700 bg-stone-800/60 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 shrink-0">
                  <div className="text-xs font-semibold text-stone-300">Start Camera</div>
                  <div className="flex items-center gap-1.5">
                    {(['chase', 'cockpit', 'drift', 'hood'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCameraMode(mode)}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          cameraMode === mode
                            ? 'border-emerald-500 bg-emerald-950/50 text-emerald-300'
                            : 'border-stone-700 bg-stone-800/60 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        {mode === 'cockpit'
                          ? '1st Person'
                          : mode === 'chase'
                            ? 'Chase'
                            : mode === 'drift'
                              ? 'Wide'
                              : 'Hood'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Weather & Time of Day Atmosphere Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-stone-800 bg-stone-950/60 p-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Weather Conditions</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'clear', label: 'Clear', Icon: Sun },
                      { id: 'overcast', label: 'Cloudy', Icon: Wind },
                      { id: 'rain', label: 'Rain', Icon: CloudRain },
                      { id: 'storm', label: 'Storm', Icon: CloudLightning },
                    ] as const).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setWeather(id);
                          setProgress(saveDriftSelection({ selectedWeather: id }));
                        }}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          weather === id
                            ? 'border-sky-400 bg-sky-950/60 text-sky-300'
                            : 'border-stone-700 bg-stone-800/70 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Time of Day</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'auto', label: 'Track', Icon: Sparkles },
                      { id: 'day', label: 'Day', Icon: Sun },
                      { id: 'sunset', label: 'Sunset', Icon: Sunset },
                      { id: 'night', label: 'Night', Icon: Moon },
                    ] as const).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTimeOfDay(id);
                          setProgress(saveDriftSelection({ selectedTimeOfDay: id }));
                        }}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          timeOfDay === id
                            ? 'border-amber-400 bg-amber-950/55 text-amber-300'
                            : 'border-stone-700 bg-stone-800/70 text-stone-300 hover:bg-stone-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={startRace}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 px-4 text-sm font-bold text-white hover:bg-emerald-500 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {gameMode === 'championship'
                      ? `Start 3-Race GP Cup (${activeTrack.name})`
                      : gameMode === 'elimination'
                        ? `Start Elimination (${activeTrack.name})`
                        : gameMode === 'time-attack'
                          ? `Start Time Attack (${activeTrack.name})`
                          : `Start ${activeTrack.laps}-Lap Race (${activeTrack.name})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setControlsModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 py-3 px-4 text-xs font-bold text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap"
                >
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <span>Mobile Controls</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pause Modal */}
        {phase === 'paused' && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/85 p-4">
            <div className="w-full max-w-xs rounded-2xl border border-stone-700 bg-stone-900 p-5 text-center text-white space-y-3">
              <h2 className="font-display text-xl font-bold">Race Paused</h2>
              <button
                type="button"
                onClick={() => setPhase('running')}
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunNonce((n) => n + 1);
                  setPhase('running');
                }}
                className="w-full rounded-lg border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
              >
                Restart Circuit
              </button>
              <button
                type="button"
                onClick={() => setPhase('ready')}
                className="w-full rounded-lg border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-300 hover:bg-stone-700"
              >
                Back to Garage
              </button>
            </div>
          </div>
        )}

        {/* Finish Podium / Cup Standings Summary Modal */}
        {phase === 'finished' && summary && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-950/85 p-4">
            <div className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl border border-emerald-500/40 bg-stone-900 p-6 text-white space-y-4 shadow-2xl">
              <div className="text-center space-y-1">
                <Trophy
                  className={`w-9 h-9 mx-auto ${
                    summary.playerEliminated
                      ? 'text-rose-400'
                      : summary.position === 1
                        ? 'text-amber-400'
                        : summary.position === 2
                          ? 'text-stone-300'
                          : 'text-amber-600'
                  }`}
                />
                <h2 className="font-display text-2xl font-bold">
                  {summary.playerEliminated
                    ? `Knocked Out · ${formatOrdinalPlace(summary.position)} Place`
                    : summary.gameMode === 'championship' && cupState?.active
                      ? cupState.round >= 2
                        ? cupState.standings[0]?.isPlayer
                          ? 'Grand Prix Cup Champion!'
                          : `Cup Complete · ${formatOrdinalPlace(summary.position)} in Final`
                        : `Cup Round ${cupState.round + 1}/3 · ${formatOrdinalPlace(summary.position)} Place`
                      : summary.gameMode === 'time-attack'
                        ? 'Time Attack Complete!'
                        : `${formatOrdinalPlace(summary.position)} Place · Checkered Flag!`}
                </h2>
                <p className="text-xs text-stone-400">
                  {activeTrack.name} · {getDriftCarClassById(summary.carClass).name}
                  {summary.pitStopsMade > 0 ? ` · ${summary.pitStopsMade} Pit Service` : ''}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400 flex items-center justify-center gap-1">
                    <Timer className="w-3 h-3" />
                    <span>Total Time</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-white tabular-nums">
                    {formatRaceMs(summary.totalRaceMs)}
                  </div>
                  {summary.isNewBestRace && (
                    <span className="text-[10px] font-bold text-emerald-400">NEW BEST</span>
                  )}
                </div>

                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400">Best Lap</div>
                  <div className="mt-1 font-mono text-sm font-bold text-sky-400 tabular-nums">
                    {formatRaceMs(summary.bestLapMs)}
                  </div>
                  {summary.isNewBestLap && (
                    <span className="text-[10px] font-bold text-emerald-400">NEW LAP</span>
                  )}
                </div>

                <div className="rounded-lg border border-stone-700 bg-stone-800/70 p-2.5">
                  <div className="text-[10px] text-stone-400">Race Points</div>
                  <div className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {summary.driftScore.toLocaleString()}
                  </div>
                </div>
              </div>

              {summary.gameMode === 'championship' && cupState && cupState.standings.length > 0 ? (
                <div className="rounded-lg border border-amber-500/35 bg-stone-800/60 divide-y divide-stone-700/60 text-xs font-mono tabular-nums">
                  <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                    Grand Prix Cup Standings (Round {cupState.round + 1}/3)
                  </div>
                  {cupState.standings.map((st, idx) => (
                    <div
                      key={st.id}
                      className={`flex items-center justify-between px-3 py-1.5 ${
                        st.isPlayer ? 'text-emerald-300 font-bold bg-emerald-950/35' : 'text-stone-300'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-5 text-stone-400">#{idx + 1}</span>
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span>{st.name}</span>
                      </span>
                      <span className="text-amber-300 font-bold">{st.points} pts</span>
                    </div>
                  ))}
                </div>
              ) : (
                summary.standings.length > 0 &&
                summary.gameMode !== 'time-attack' && (
                  <div className="rounded-lg border border-stone-700 bg-stone-800/60 divide-y divide-stone-700/60 text-xs font-mono tabular-nums">
                    {summary.standings.map((st) => (
                      <div
                        key={st.id}
                        className={`flex items-center justify-between px-3 py-1.5 ${
                          st.isPlayer ? 'text-emerald-300 font-bold bg-emerald-950/35' : 'text-stone-300'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-5 text-stone-400">
                            {st.eliminated ? 'KO' : `P${st.position}`}
                          </span>
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: st.color }}
                          />
                          <span>{st.name}</span>
                        </span>
                        <span className="text-stone-400">
                          {st.eliminated
                            ? 'ELIMINATED'
                            : st.position === 1
                              ? 'WINNER'
                              : `+${st.gapSec.toFixed(1)}s`}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              )}

              <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-950/50 border border-emerald-700/40 py-2 text-xs font-semibold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{summary.xpEarned} Arcade XP · Personal Best Ghost Saved!</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhase('ready')}
                  className="rounded-xl border border-stone-700 bg-stone-800 py-2.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                >
                  Change Circuit
                </button>
                {summary.gameMode === 'championship' && cupState?.active && cupState.round < 2 ? (
                  <button
                    type="button"
                    onClick={startNextCupRace}
                    className="rounded-xl bg-amber-500 py-2.5 text-xs font-black text-stone-950 hover:bg-amber-400"
                  >
                    Next Cup Race ({cupState.round + 2}/3)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRace}
                    className="rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    {summary.gameMode === 'championship' ? 'New 3-Race Cup' : 'Race Again'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Customize Mobile Controls Modal */}
        {controlsModalOpen && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/88 p-4">
            <div className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-5 text-white space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-lg font-bold">Customize Mobile Controls</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setControlsModalOpen(false)}
                  className="rounded-lg border border-stone-700 bg-stone-800 px-3 py-1 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                >
                  Done
                </button>
              </div>

              {/* Steering Style */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-300">Steering Mode</div>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'slider', label: 'Analog Slider' },
                    { id: 'buttons', label: 'Left / Right Buttons' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateTouchConfig({ steerMode: opt.id })}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        touchConfig.steerMode === opt.id
                          ? 'border-emerald-500 bg-emerald-950/55 text-emerald-300'
                          : 'border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Layout Handedness */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-stone-300">Layout Side</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateTouchConfig({ swapSides: false })}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      !touchConfig.swapSides
                        ? 'border-emerald-500 bg-emerald-950/55 text-emerald-300'
                        : 'border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    Steer Left · Pedals Right
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTouchConfig({ swapSides: true })}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      touchConfig.swapSides
                        ? 'border-emerald-500 bg-emerald-950/55 text-emerald-300'
                        : 'border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    Pedals Left · Steer Right
                  </button>
                </div>
              </div>

              {/* Control Size & Steering Sensitivity */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Button Size</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { val: 0.85, label: 'Small' },
                      { val: 1, label: 'Med' },
                      { val: 1.15, label: 'Large' },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => updateTouchConfig({ scale: s.val })}
                        className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                          Math.abs(touchConfig.scale - s.val) < 0.05
                            ? 'border-sky-400 bg-sky-950/50 text-sky-300'
                            : 'border-stone-700 bg-stone-800 text-stone-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Steer Response</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { val: 0.78, label: 'Smooth' },
                      { val: 1, label: 'Normal' },
                      { val: 1.28, label: 'Sharp' },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => updateTouchConfig({ steerSensitivity: s.val })}
                        className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                          Math.abs(touchConfig.steerSensitivity - s.val) < 0.05
                            ? 'border-amber-400 bg-amber-950/50 text-amber-300'
                            : 'border-stone-700 bg-stone-800 text-stone-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Opacity + Auto-Gas */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Overlay Opacity</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0.65, 0.85, 1].map((op) => (
                      <button
                        key={op}
                        type="button"
                        onClick={() => updateTouchConfig({ opacity: op })}
                        className={`rounded-lg border py-1.5 text-[11px] font-mono font-semibold ${
                          Math.abs(touchConfig.opacity - op) < 0.05
                            ? 'border-emerald-400 bg-emerald-950/50 text-emerald-300'
                            : 'border-stone-700 bg-stone-800 text-stone-300'
                        }`}
                      >
                        {Math.round(op * 100)}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-300">Throttle Mode</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAutoGas(true)}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                        autoGas
                          ? 'border-sky-400 bg-sky-950/50 text-sky-300'
                          : 'border-stone-700 bg-stone-800 text-stone-300'
                      }`}
                    >
                      Auto-Gas
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoGas(false)}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                        !autoGas
                          ? 'border-sky-400 bg-sky-950/50 text-sky-300'
                          : 'border-stone-700 bg-stone-800 text-stone-300'
                      }`}
                    >
                      Gas Pedal
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Mini Preview */}
              <div className="rounded-xl border border-stone-800 bg-stone-950 p-3 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-stone-400">
                  Live Layout Preview
                </div>
                <div
                  className={`flex items-center justify-between gap-2 ${
                    touchConfig.swapSides ? 'flex-row-reverse' : 'flex-row'
                  }`}
                  style={{ opacity: touchConfig.opacity }}
                >
                  {touchConfig.steerMode === 'buttons' ? (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-lg border border-white/25 bg-stone-900 px-3 py-2 text-xs font-black">◀</span>
                      <span className="rounded-lg border border-white/25 bg-stone-900 px-3 py-2 text-xs font-black">▶</span>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-white/25 bg-stone-900 px-5 py-2 text-[10px] font-bold text-emerald-300">
                      ◀ SLIDER ▶
                    </div>
                  )}
                  <div className="flex items-center gap-1 text-[10px] font-bold">
                    <span className="rounded bg-rose-700 px-2 py-1.5">BRK</span>
                    <span className="rounded bg-amber-600 px-2 py-1.5">SLD</span>
                    <span className="rounded bg-sky-700 px-2 py-1.5">N2O</span>
                    {!autoGas && <span className="rounded bg-emerald-600 px-2 py-1.5">GAS</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => updateTouchConfig({ ...DEFAULT_DRIFT_TOUCH_CONFIG })}
                  className="rounded-lg border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-700"
                >
                  Reset Default
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTouchMode(true);
                    setControlsModalOpen(false);
                  }}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Enable Touch &amp; Save
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Online Multiplayer Lobbies & Room Modal */}
        {showOnlineModal && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/88 p-4">
            <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-2xl border border-stone-700 bg-stone-900 p-5 text-white space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-sky-400" />
                  <h3 className="font-display text-lg font-bold">Apex GT Online Multiplayer (P2P WebRTC)</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOnlineModal(false)}
                  className="rounded-lg border border-stone-700 bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
                >
                  Close
                </button>
              </div>

              {onlineError && (
                <div className="flex items-center gap-2 rounded-xl bg-rose-950/75 border border-rose-600/50 p-3 text-xs text-rose-200 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{onlineError}</span>
                </div>
              )}

              {/* Driver Nickname */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-300">Driver Callsign / Nickname</label>
                <input
                  type="text"
                  maxLength={32}
                  value={onlineNickname}
                  onChange={(e) => setOnlineNickname(e.target.value)}
                  onBlur={async () => {
                    const u = auth.currentUser;
                    if (u) {
                      const cleaned = sanitizeNickname(onlineNickname, u.displayName || 'Driver');
                      setOnlineNickname(cleaned);
                      await saveUserNickname(u, cleaned).catch(() => {});
                    }
                  }}
                  placeholder="Enter your driver name..."
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-xs text-white font-mono focus:border-sky-500 focus:outline-none"
                />
              </div>

              {/* Active Room Status / Control */}
              {activeOnlineRoom ? (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Radio className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-emerald-300">
                        Room Code <span className="font-mono text-sm text-white ml-1.5">{activeOnlineRoom.id}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-stone-300">
                      <Wifi className={`w-3.5 h-3.5 ${webrtcState === 'connected' ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span className="capitalize">{webrtcState}</span>
                      {webrtcPingMs > 0 && <span className="text-stone-400">· {webrtcPingMs}ms</span>}
                    </div>
                  </div>

                  {(() => {
                    const hostBadge = activeOnlineRoom.hostUid
                      ? staffBadges.get(activeOnlineRoom.hostUid) ?? null
                      : null;
                    const guestBadge = activeOnlineRoom.guestUid
                      ? staffBadges.get(activeOnlineRoom.guestUid) ?? null
                      : null;
                    return (
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono text-stone-300">
                    <div
                      className={`rounded-lg p-2.5 border ${
                        hostBadge
                          ? getStaffTileClasses(hostBadge, 'dark')
                          : 'bg-stone-900 border-stone-800'
                      }`}
                    >
                      <div className="text-[10px] text-stone-400">Host Driver</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white truncate">{activeOnlineRoom.hostName}</span>
                        <StaffBadge badge={hostBadge} size="xs" surface="dark" />
                      </div>
                    </div>
                    <div
                      className={`rounded-lg p-2.5 border ${
                        guestBadge
                          ? getStaffTileClasses(guestBadge, 'dark')
                          : 'bg-stone-900 border-stone-800'
                      }`}
                    >
                      <div className="text-[10px] text-stone-400">Guest Rival</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white truncate">
                          {activeOnlineRoom.guestName || 'Waiting for rival...'}
                        </span>
                        <StaffBadge badge={guestBadge} size="xs" surface="dark" />
                      </div>
                    </div>
                  </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const invite = buildDriftInviteUrl(activeOnlineRoom.id);
                        navigator.clipboard.writeText(invite).then(() => {
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2500);
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-600 transition-colors"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'Invite Link Copied!' : 'Copy Invite Link'}</span>
                    </button>

                    {activeOnlineRoom.status === 'open' ? (
                      <div className="text-xs text-amber-300 font-semibold">
                        Waiting for opponent to join room...
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setGameMode('multiplayer');
                          setPhase('running');
                          setRunNonce((n) => n + 1);
                          setShowOnlineModal(false);
                          driftAudio.playCountdown(soundEnabled, 3);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Launch 1v1 Race Now</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleLeaveOnlineRoom}
                      className="ml-auto rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/50"
                    >
                      Leave Room
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {driftBannedNow && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                      Multiplayer suspended: {activeBan?.reason}
                    </div>
                  )}
                  {!driftBannedNow && multiplayerFrozen && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-200">
                      Multiplayer matchmaking is temporarily frozen by an administrator.
                    </div>
                  )}
                  {/* Create Room Section */}
                  <div className="rounded-2xl border border-stone-800 bg-stone-950 p-4 space-y-3">
                    <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Create New 1v1 Racing Room</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-semibold text-stone-400">Track Circuit</label>
                        <select
                          value={trackId}
                          onChange={(e) => setTrackId(e.target.value as DriftTrackId)}
                          className="w-full mt-1 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs text-white"
                        >
                          {DRIFT_TRACKS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.location})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-stone-400">Race Laps</label>
                        <select
                          value={multiplayerLaps}
                          onChange={(e) => setMultiplayerLaps(Number(e.target.value) || 2)}
                          className="w-full mt-1 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs text-white font-mono"
                        >
                          <option value={1}>1 Lap Sprint</option>
                          <option value={2}>2 Laps Standard</option>
                          <option value={3}>3 Laps Grand Prix</option>
                          <option value={5}>5 Laps Endurance</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMultiplayerVisibility('public')}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            multiplayerVisibility === 'public' ? 'border-sky-500 bg-sky-950/60 text-sky-300' : 'border-stone-700 bg-stone-900 text-stone-400'
                          }`}
                        >
                          Public Lobby
                        </button>
                        <button
                          type="button"
                          onClick={() => setMultiplayerVisibility('link')}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            multiplayerVisibility === 'link' ? 'border-sky-500 bg-sky-950/60 text-sky-300' : 'border-stone-700 bg-stone-900 text-stone-400'
                          }`}
                        >
                          Invite Code Only
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={
                          onlineCreating ||
                          driftMatchmakingBlocked ||
                          (multiplayerVisibility === 'public' && !publicLobbiesEnabled)
                        }
                        onClick={handleCreateOnlineRoom}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>
                          {driftBannedNow
                            ? 'Suspended'
                            : multiplayerFrozen
                              ? 'Matchmaking Frozen'
                              : onlineCreating
                                ? 'Creating Room...'
                                : 'Create P2P Room'}
                        </span>
                      </button>
                    </div>
                    {multiplayerVisibility === 'public' && !publicLobbiesEnabled && (
                      <p className="text-[11px] text-amber-300">
                        Public Drift lobbies are paused by an administrator. Switch to Invite Code Only.
                      </p>
                    )}
                  </div>

                  {/* Join Room by Code */}
                  <div className="rounded-2xl border border-stone-800 bg-stone-950 p-4 space-y-3">
                    <div className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Join with 6-Character Room Code</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        placeholder="e.g. APEX84"
                        className="flex-1 rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2.5 text-xs text-white font-mono uppercase tracking-widest focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={onlineJoining || driftMatchmakingBlocked || roomCodeInput.trim().length < 4}
                        onClick={() => handleJoinOnlineRoom()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50 transition-colors"
                      >
                        <span>{onlineJoining ? 'Joining...' : 'Join Room'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Public Lobbies List */}
                  {publicRooms.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-stone-300 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Open Public Racing Lobbies ({publicRooms.length})</span>
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {publicRooms.map((rm) => {
                          const tr = getDriftTrackById(rm.trackId);
                          const hostBadge = rm.hostUid ? staffBadges.get(rm.hostUid) ?? null : null;
                          return (
                            <div
                              key={rm.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                                hostBadge
                                  ? getStaffTileClasses(hostBadge, 'dark')
                                  : 'border-stone-800 bg-stone-950 hover:border-stone-700'
                              }`}
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                                  <span>{tr.name}</span>
                                  <span className="font-mono text-[10px] text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30">
                                    {rm.id}
                                  </span>
                                </div>
                                <div className="text-[10px] text-stone-400 flex flex-wrap items-center gap-1.5">
                                  <span>Host: {rm.hostName}</span>
                                  <StaffBadge badge={hostBadge} size="xs" surface="dark" />
                                  <span>· {rm.laps} Laps · {rm.hostCarClass.toUpperCase()}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={onlineJoining || driftMatchmakingBlocked}
                                onClick={() => handleJoinOnlineRoom(rm.id)}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 shrink-0"
                              >
                                Join
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
