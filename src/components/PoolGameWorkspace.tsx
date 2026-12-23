import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bot,
  Check,
  ChevronLeft,
  CircleDot,
  Copy,
  Globe,
  Link2,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trash2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { auth, signInGuestAnonymously } from '../firebase';
import {
  isDefaultNickname,
  loadUserNickname,
  NICKNAME_CHANGED_EVENT,
  sanitizeRoomCode,
  saveUserNickname,
  type OnlineVisibility,
} from '../engine/onlineChessService';
import {
  buildPoolInviteUrl,
  cancelOnlinePoolRoom,
  createOnlinePoolRoom,
  decodePoolBallToken,
  fetchOnlinePoolGameById,
  forfeitOnlinePoolRoom,
  joinOnlinePoolRoom,
  submitPoolShotState,
  subscribeToOnlinePoolRoom,
  subscribeToOpenPoolLobby,
  type OnlinePoolGame,
  type OnlinePoolMode,
  type PoolBallState,
} from '../engine/onlinePoolService';
import { POOL_TRICK_SHOTS, type TrickObstacle } from '../data/poolTrickShots';
import { useFullscreen } from '../hooks/useFullscreen';
import {
  ARCADE_UNLOCKABLES,
  POOL_CUE_STYLES,
  POOL_FELT_THEMES,
  type PoolCueStyle,
  type PoolFeltTheme,
} from '../types/arcade';
import {
  ARCADE_XP_CHANGED_EVENT,
  isItemUnlocked,
  loadArcadeState,
  recordDailyProgress,
  recordPoolMatchResult,
  selectPoolCue,
  selectPoolFelt,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import { isBanActive } from '../engine/adminService';
import { useStaffBadges } from '../hooks/useStaffBadges';
import { StaffBadge, getStaffTileClasses } from './StaffBadge';
import type { BannedUserRecord } from '../types/admin';
import { playPoolSound } from '../utils/poolAudio';
import { useLiveArcadeReporter } from '../hooks/useLiveArcadeReporter';

interface PoolGameWorkspaceProps {
  soundEnabled: boolean;
  initialOnlineRoomCode?: string | null;
  onClearInitialRoomCode?: () => void;
  onBackToHub?: () => void;
  onStatsChange?: () => void;
  publicLobbiesEnabled?: boolean;
  guestPlayEnabled?: boolean;
  multiplayerFrozen?: boolean;
  activeBan?: BannedUserRecord | null;
  adminNicknameOverride?: string;
}

type PoolOpponentMode = 'vs-ai' | 'two-player' | 'online';
type PoolRulesVariant = '8-ball' | '9-ball' | 'trick-shot';
type BallGroup = 'solid' | 'stripe' | null;

const TABLE_W = 880;
const TABLE_H = 440;
const RAIL_PAD = 42;
const FELT_X0 = RAIL_PAD;
const FELT_X1 = TABLE_W - RAIL_PAD;
const FELT_Y0 = RAIL_PAD;
const FELT_Y1 = TABLE_H - RAIL_PAD;
const BALL_R = 12.2;

const POCKETS = [
  { x: FELT_X0 + 4, y: FELT_Y0 + 4, r: 22 },
  { x: TABLE_W / 2, y: FELT_Y0 - 2, r: 20 },
  { x: FELT_X1 - 4, y: FELT_Y0 + 4, r: 22 },
  { x: FELT_X0 + 4, y: FELT_Y1 - 4, r: 22 },
  { x: TABLE_W / 2, y: FELT_Y1 + 2, r: 20 },
  { x: FELT_X1 - 4, y: FELT_Y1 - 4, r: 22 },
];

const BALL_COLORS: Record<number, string> = {
  0: '#F8FAFC',
  1: '#EAB308',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#EA580C',
  6: '#16A34A',
  7: '#881337',
  8: '#111827',
  9: '#EAB308',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#EA580C',
  14: '#16A34A',
  15: '#881337',
};

function createEightBallRack(): PoolBallState[] {
  const balls: PoolBallState[] = [
    { id: 0, x: 228, y: TABLE_H / 2, vx: 0, vy: 0, potted: false },
  ];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const apexX = 626;
  const apexY = TABLE_H / 2;
  const dx = BALL_R * 1.76;
  const dy = BALL_R * 2.04;
  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = order[idx++];
      balls.push({
        id,
        x: apexX + row * dx,
        y: apexY + (col - row / 2) * dy,
        vx: 0,
        vy: 0,
        potted: false,
      });
    }
  }
  return balls;
}

function createNineBallRack(): PoolBallState[] {
  const balls: PoolBallState[] = [
    { id: 0, x: 228, y: TABLE_H / 2, vx: 0, vy: 0, potted: false },
  ];
  const apexX = 610;
  const apexY = TABLE_H / 2;
  const dx = BALL_R * 1.78;
  const dy = BALL_R * 2.06;

  // Diamond 9-ball formation: 1 at apex, 9 in center
  const positions: { id: number; rx: number; ry: number }[] = [
    { id: 1, rx: 0, ry: 0 },
    { id: 2, rx: 1, ry: -0.5 },
    { id: 3, rx: 1, ry: 0.5 },
    { id: 4, rx: 2, ry: -1 },
    { id: 9, rx: 2, ry: 0 },
    { id: 5, rx: 2, ry: 1 },
    { id: 6, rx: 3, ry: -0.5 },
    { id: 7, rx: 3, ry: 0.5 },
    { id: 8, rx: 4, ry: 0 },
  ];

  for (const p of positions) {
    balls.push({
      id: p.id,
      x: apexX + p.rx * dx,
      y: apexY + p.ry * dy,
      vx: 0,
      vy: 0,
      potted: false,
    });
  }
  return balls;
}

function clonePresetBalls(presetId: string): { balls: PoolBallState[]; obstacles: TrickObstacle[] } {
  const preset = POOL_TRICK_SHOTS.find((p) => p.id === presetId) ?? POOL_TRICK_SHOTS[0];
  return {
    balls: preset.balls.map((b) => ({ ...b, vx: 0, vy: 0 })),
    obstacles: preset.obstacles.map((o) => ({ ...o })),
  };
}

function getLowestObjectBallId(balls: PoolBallState[]): number | null {
  let minId: number | null = null;
  for (const b of balls) {
    if (b.id === 0 || b.potted) continue;
    if (minId === null || b.id < minId) minId = b.id;
  }
  return minId;
}

export const PoolGameWorkspace: React.FC<PoolGameWorkspaceProps> = ({
  soundEnabled,
  initialOnlineRoomCode,
  onClearInitialRoomCode,
  onBackToHub,
  onStatsChange,
  publicLobbiesEnabled = true,
  guestPlayEnabled = true,
  multiplayerFrozen = false,
  activeBan = null,
  adminNicknameOverride,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spinPadRef = useRef<HTMLDivElement>(null);

  const [variant, setVariant] = useState<PoolRulesVariant>('8-ball');
  const [mode, setMode] = useState<PoolOpponentMode>('vs-ai');
  const [trickPresetId, setTrickPresetId] = useState<string>(POOL_TRICK_SHOTS[0].id);
  const [trickShotsTaken, setTrickShotsTaken] = useState<number>(0);

  const [arcadeState, setArcadeState] = useState(() => loadArcadeState());
  const [cueStyleId, setCueStyleId] = useState<string>(
    () => loadArcadeState().poolStats.selectedCueId
  );
  const [feltThemeId, setFeltThemeId] = useState<string>(
    () => loadArcadeState().poolStats.selectedFeltId ?? POOL_FELT_THEMES[0].id
  );
  const [lockerTab, setLockerTab] = useState<'cues' | 'felt'>('cues');
  const [unlockNote, setUnlockNote] = useState<string | null>(null);
  const {
    containerRef: poolFullscreenRef,
    isFullscreen,
    toggleFullscreen,
  } = useFullscreen<HTMLDivElement>();

  const [turn, setTurn] = useState<1 | 2>(1);
  const [groups, setGroups] = useState<{ 1: BallGroup; 2: BallGroup }>({ 1: null, 2: null });
  const [isShooting, setIsShooting] = useState<boolean>(false);
  const [ballInHand, setBallInHand] = useState<boolean>(false);
  const [powerPct, setPowerPct] = useState<number>(68);
  const [spin, setSpin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [statusBanner, setStatusBanner] = useState<string>(
    'Drag on felt to aim · Adjust Spin English · Strike!'
  );
  const [winner, setWinner] = useState<{
    player: 1 | 2;
    reason: string;
    stars?: number;
  } | null>(null);
  const [pottedIds, setPottedIds] = useState<number[]>([]);
  const [player1MatchPots, setPlayer1MatchPots] = useState<number>(0);

  // Online Multiplayer State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const staffBadges = useStaffBadges(firebaseUser);
  const [onlineNickname, setOnlineNickname] = useState<string>('Player');
  const [activeOnlineGame, setActiveOnlineGame] = useState<OnlinePoolGame | null>(null);
  const [openLobbyRooms, setOpenLobbyRooms] = useState<OnlinePoolGame[]>([]);
  const [onlineVisibility, setOnlineVisibility] = useState<OnlineVisibility>('public');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [onlineBusy, setOnlineBusy] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const ballsRef = useRef<PoolBallState[]>(createEightBallRack());
  const obstaclesRef = useRef<TrickObstacle[]>([]);
  const aimAngleRef = useRef<number>(0);
  const powerRef = useRef<number>(0.68);
  const spinRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  spinRef.current = spin;

  const cuePullUiRef = useRef<number>(0);
  const turnRef = useRef<1 | 2>(1);
  turnRef.current = turn;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const modeRef = useRef<PoolOpponentMode>(mode);
  modeRef.current = mode;
  const variantRef = useRef<PoolRulesVariant>(variant);
  variantRef.current = variant;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const trickPresetRef = useRef(trickPresetId);
  trickPresetRef.current = trickPresetId;
  const trickShotsRef = useRef(trickShotsTaken);
  trickShotsRef.current = trickShotsTaken;
  const activeOnlineGameRef = useRef<OnlinePoolGame | null>(activeOnlineGame);
  activeOnlineGameRef.current = activeOnlineGame;
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;

  const cueStyleRef = useRef<PoolCueStyle>(
    POOL_CUE_STYLES.find((c) => c.id === cueStyleId) ?? POOL_CUE_STYLES[0]
  );
  cueStyleRef.current =
    POOL_CUE_STYLES.find((c) => c.id === cueStyleId) ?? POOL_CUE_STYLES[0];

  const feltThemeRef = useRef<PoolFeltTheme>(
    POOL_FELT_THEMES.find((f) => f.id === feltThemeId) ?? POOL_FELT_THEMES[0]
  );
  feltThemeRef.current =
    POOL_FELT_THEMES.find((f) => f.id === feltThemeId) ?? POOL_FELT_THEMES[0];

  const shotTrackingRef = useRef<{
    active: boolean;
    firstHitId: number | null;
    pottedThisTurn: number[];
    cueScratched: boolean;
    shotAngle: number;
    shotSpeed: number;
    spinX: number;
    spinY: number;
    spinAppliedOnHit: boolean;
  }>({
    active: false,
    firstHitId: null,
    pottedThisTurn: [],
    cueScratched: false,
    shotAngle: 0,
    shotSpeed: 0,
    spinX: 0,
    spinY: 0,
    spinAppliedOnHit: false,
  });

  const dragAimRef = useRef<{ active: boolean; prevAngle: number }>({
    active: false,
    prevAngle: 0,
  });
  const spinDragRef = useRef<boolean>(false);
  const fineAimIntervalRef = useRef<number | null>(null);
  const [precisionAim, setPrecisionAim] = useState<boolean>(false);
  const powerSliderDragRef = useRef<{
    active: boolean;
    startX: number;
    currentPower: number;
  }>({ active: false, startX: 0, currentPower: 0 });
  const [sliderPullPct, setSliderPullPct] = useState<number>(0);

  const p1PotsRef = useRef<number>(0);
  p1PotsRef.current = player1MatchPots;
  const lastRemoteShotSyncedRef = useRef<number>(-1);

  const poolTelemetryRef = useRef({
    variant,
    mode,
    turn,
    ballInHand,
    groups,
    pottedIds,
    statusBanner,
  });
  poolTelemetryRef.current = {
    variant,
    mode,
    turn,
    ballInHand,
    groups,
    pottedIds,
    statusBanner,
  };

  useLiveArcadeReporter({
    active: mode !== 'online' && !winner,
    gameId: 'pool',
    nickname: adminNicknameOverride || onlineNickname,
    modeLabel:
      variant === 'trick-shot'
        ? 'Trick Shot Lab'
        : `${variant === '9-ball' ? '9-Ball' : '8-Ball'} · ${mode === 'vs-ai' ? 'vs Bot' : '2P Local'}`,
    opponentLabel:
      variant === 'trick-shot'
        ? 'Trick Challenge'
        : mode === 'vs-ai'
          ? 'Pool AI Bot'
          : 'Local Player 2',
    headline: `${pottedIds.length} potted · ${mode === 'vs-ai' && turn === 2 ? 'Bot Turn' : `P${turn} Turn`}`,
    resetKey: `${mode}-${variant}-${trickPresetId}`,
    getStatePayload: () => {
      const snap = poolTelemetryRef.current;
      return {
        variant: snap.variant,
        mode: snap.mode,
        turn: snap.turn,
        ballInHand: snap.ballInHand,
        g1: snap.groups[1] || '',
        g2: snap.groups[2] || '',
        potted: snap.pottedIds,
        banner: snap.statusBanner.slice(0, 80),
        balls: ballsRef.current.map((b) => ({
          id: b.id,
          x: Math.round(b.x),
          y: Math.round(b.y),
          p: b.potted ? 1 : 0,
        })),
      };
    },
  });

  // Firebase Auth & Nickname bootstrap for Online Pool
  useEffect(() => {
    let mounted = true;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      if (u) {
        setFirebaseUser(u);
        const nick = await loadUserNickname(u);
        if (mounted) {
          setOnlineNickname(
            adminNicknameOverride && !isDefaultNickname(adminNicknameOverride)
              ? adminNicknameOverride.trim()
              : nick
          );
        }
      } else {
        setFirebaseUser(null);
      }
    });
    return () => {
      mounted = false;
      unsub();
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

  // Subscribe to open pool lobby when online tab is active
  useEffect(() => {
    if (mode !== 'online' || !firebaseUser) {
      setOpenLobbyRooms([]);
      return;
    }
    const unsub = subscribeToOpenPoolLobby(
      (list) => setOpenLobbyRooms(list),
      () => {}
    );
    return () => unsub();
  }, [firebaseUser, mode]);

  // Handle incoming ?poolRoom= invite link
  useEffect(() => {
    if (!initialOnlineRoomCode) return;
    const clean = sanitizeRoomCode(initialOnlineRoomCode);
    if (clean.length < 4) return;
    setMode('online');
    setJoinCodeInput(clean);
    fetchOnlinePoolGameById(clean)
      .then(async (room) => {
        if (!room) {
          setOnlineError(`Pool room ${clean} was not found or already closed.`);
          onClearInitialRoomCode?.();
          return;
        }
        let user = auth.currentUser;
        if (!user) {
          user = await signInGuestAnonymously();
        }
        const nick = await loadUserNickname(user);
        setOnlineNickname(nick);
        if (room.status === 'open' && room.hostUid !== user.uid) {
          const joined = await joinOnlinePoolRoom(room.id, user, nick);
          setActiveOnlineGame(joined);
        } else {
          setActiveOnlineGame(room);
        }
        onClearInitialRoomCode?.();
      })
      .catch((err) => {
        setOnlineError(err instanceof Error ? err.message : 'Unable to open invite room.');
      });
  }, [initialOnlineRoomCode, onClearInitialRoomCode]);

  // Subscribe to active online pool room and apply remote updates
  useEffect(() => {
    if (!activeOnlineGame?.id || !firebaseUser) return;
    const unsub = subscribeToOnlinePoolRoom(
      activeOnlineGame.id,
      (updated) => {
        if (!updated) {
          setActiveOnlineGame(null);
          return;
        }
        setActiveOnlineGame(updated);
        if (modeRef.current !== 'online') setMode('online');
        if (variantRef.current !== updated.mode) setVariant(updated.mode);

        // Apply remote board snapshot whenever a shot finishes remotely
        if (!shotTrackingRef.current.active && updated.shotCount !== lastRemoteShotSyncedRef.current) {
          lastRemoteShotSyncedRef.current = updated.shotCount;
          if (updated.balls.length > 0) {
            ballsRef.current = updated.balls.map(decodePoolBallToken);
            obstaclesRef.current = [];
          }
          setTurn(updated.turn);
          setGroups({
            1: updated.p1Group || null,
            2: updated.p2Group || null,
          });
          setBallInHand(updated.ballInHand);
          setPottedIds(
            ballsRef.current.filter((b) => b.id !== 0 && b.potted).map((b) => b.id)
          );
          if (updated.lastStatusText) {
            setStatusBanner(updated.lastStatusText);
          }
          if (updated.status === 'finished' && (updated.winner === '1' || updated.winner === '2')) {
            setWinner({
              player: updated.winner === '1' ? 1 : 2,
              reason: updated.endReason || 'Online match finished.',
            });
          } else {
            setWinner(null);
          }
        }
      },
      () => {}
    );
    return () => unsub();
  }, [activeOnlineGame?.id, firebaseUser]);

  const myOnlineSeat: 1 | 2 | null = useMemo(() => {
    if (!activeOnlineGame || !firebaseUser) return null;
    if (activeOnlineGame.p1Uid === firebaseUser.uid) return 1;
    if (activeOnlineGame.p2Uid === firebaseUser.uid) return 2;
    return null;
  }, [activeOnlineGame, firebaseUser]);

  const resetRack = useCallback(
    (
      nextVariant: PoolRulesVariant = variant,
      nextMode: PoolOpponentMode = mode,
      nextTrickId: string = trickPresetId
    ) => {
      const effectiveMode: PoolOpponentMode =
        nextVariant === 'trick-shot' ? 'vs-ai' : nextMode;

      if (nextVariant === '8-ball') {
        ballsRef.current = createEightBallRack();
        obstaclesRef.current = [];
      } else if (nextVariant === '9-ball') {
        ballsRef.current = createNineBallRack();
        obstaclesRef.current = [];
      } else {
        const loaded = clonePresetBalls(nextTrickId);
        ballsRef.current = loaded.balls;
        obstaclesRef.current = loaded.obstacles;
      }

      aimAngleRef.current = 0;
      powerRef.current = 0.68;
      setPowerPct(68);
      setVariant(nextVariant);
      setMode(effectiveMode);
      setTrickPresetId(nextTrickId);
      setTrickShotsTaken(0);
      trickShotsRef.current = 0;
      setTurn(1);
      setGroups({ 1: null, 2: null });
      setIsShooting(false);
      setBallInHand(false);
      setWinner(null);
      setPottedIds([]);
      setPlayer1MatchPots(0);
      p1PotsRef.current = 0;
      shotTrackingRef.current = {
        active: false,
        firstHitId: null,
        pottedThisTurn: [],
        cueScratched: false,
        shotAngle: 0,
        shotSpeed: 0,
        spinX: 0,
        spinY: 0,
        spinAppliedOnHit: false,
      };

      if (nextVariant === 'trick-shot') {
        const preset = POOL_TRICK_SHOTS.find((p) => p.id === nextTrickId) ?? POOL_TRICK_SHOTS[0];
        setStatusBanner(`${preset.title} · Par ${preset.parShots} · ${preset.subtitle}`);
      } else if (nextVariant === '9-ball') {
        setStatusBanner(
          effectiveMode === 'vs-ai'
            ? '9-Ball Break · Must strike lowest ball (1) first'
            : '9-Ball Break · Player 1 shoots lowest ball (1)'
        );
      } else {
        setStatusBanner(
          effectiveMode === 'vs-ai'
            ? 'Your break · Drag on felt to aim, dial Spin, then Strike'
            : effectiveMode === 'two-player'
              ? 'Player 1 break · Drag on felt to aim, then Strike'
              : 'Online Room Setup · Create or join a room in the sidebar'
        );
      }
    },
    [mode, trickPresetId, variant]
  );

  const strikeCueBall = useCallback((angle: number, strengthRatio: number) => {
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (!cue || cue.potted || winnerRef.current) return;
    const clamped = Math.max(0.14, Math.min(1, strengthRatio));
    const speed = 4.8 + clamped * 17.5;
    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;

    if (variantRef.current === 'trick-shot') {
      const nextShots = trickShotsRef.current + 1;
      trickShotsRef.current = nextShots;
      setTrickShotsTaken(nextShots);
    }

    shotTrackingRef.current = {
      active: true,
      firstHitId: null,
      pottedThisTurn: [],
      cueScratched: false,
      shotAngle: angle,
      shotSpeed: speed,
      spinX: spinRef.current.x,
      spinY: spinRef.current.y,
      spinAppliedOnHit: false,
    };
    setBallInHand(false);
    setIsShooting(true);
    playPoolSound('cue', soundRef.current, clamped);
  }, []);

  // Pool Bot AI shot execution (handles both 8-Ball and 9-Ball)
  useEffect(() => {
    if (variant === 'trick-shot') return;
    if (mode !== 'vs-ai' || turn !== 2 || isShooting || winner) return;

    const timer = window.setTimeout(() => {
      const balls = ballsRef.current;
      const cue = balls.find((b) => b.id === 0)!;

      if (ballInHand || cue.potted) {
        cue.potted = false;
        cue.vx = 0;
        cue.vy = 0;
        let placedX = 240;
        let placedY = TABLE_H / 2;
        for (let attempt = 0; attempt < 24; attempt++) {
          const tx = 200 + (attempt % 6) * 75;
          const ty = 120 + Math.floor(attempt / 6) * 65;
          const blocked = balls.some(
            (b) => b.id !== 0 && !b.potted && Math.hypot(b.x - tx, b.y - ty) < BALL_R * 2.5
          );
          if (!blocked) {
            placedX = tx;
            placedY = ty;
            break;
          }
        }
        cue.x = placedX;
        cue.y = placedY;
        setBallInHand(false);
      }

      let targetList: PoolBallState[] = [];
      if (variant === '9-ball') {
        const lowest = getLowestObjectBallId(balls);
        targetList = lowest !== null ? balls.filter((b) => b.id === lowest && !b.potted) : [];
      } else {
        const aiGroup = groupsRef.current[2];
        const remainingGroupBalls = balls.filter((b) => {
          if (b.potted || b.id === 0 || b.id === 8) return false;
          if (!aiGroup) return true;
          return aiGroup === 'solid' ? b.id <= 7 : b.id >= 9;
        });
        targetList =
          remainingGroupBalls.length > 0
            ? remainingGroupBalls
            : balls.filter((b) => !b.potted && b.id === 8);
      }

      let bestAngle = 0;
      let bestScore = -9999;
      let bestPower = 0.72;

      for (const obj of targetList) {
        for (const p of POCKETS) {
          const toPx = p.x - obj.x;
          const toPy = p.y - obj.y;
          const distObjPocket = Math.hypot(toPx, toPy) || 1;
          const ux = toPx / distObjPocket;
          const uy = toPy / distObjPocket;

          const ghostX = obj.x - ux * (BALL_R * 2);
          const ghostY = obj.y - uy * (BALL_R * 2);
          if (
            ghostX < FELT_X0 + BALL_R ||
            ghostX > FELT_X1 - BALL_R ||
            ghostY < FELT_Y0 + BALL_R ||
            ghostY > FELT_Y1 - BALL_R
          ) {
            continue;
          }

          const toCx = ghostX - cue.x;
          const toCy = ghostY - cue.y;
          const distCueGhost = Math.hypot(toCx, toCy) || 1;
          const cux = toCx / distCueGhost;
          const cuy = toCy / distCueGhost;

          const alignment = cux * ux + cuy * uy;
          if (alignment < 0.24) continue;

          const blocked = balls.some((other) => {
            if (other.potted || other.id === 0 || other.id === obj.id) return false;
            const proj1 = (other.x - cue.x) * cux + (other.y - cue.y) * cuy;
            if (proj1 > 0 && proj1 < distCueGhost) {
              const perp1 = Math.abs((other.x - cue.x) * cuy - (other.y - cue.y) * cux);
              if (perp1 < BALL_R * 2.05) return true;
            }
            const proj2 = (other.x - obj.x) * ux + (other.y - obj.y) * uy;
            if (proj2 > 0 && proj2 < distObjPocket) {
              const perp2 = Math.abs((other.x - obj.x) * uy - (other.y - obj.y) * ux);
              if (perp2 < BALL_R * 2.05) return true;
            }
            return false;
          });

          const score =
            alignment * 100 -
            (distObjPocket + distCueGhost) * 0.08 -
            (blocked ? 120 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestAngle = Math.atan2(toCy, toCx);
            bestPower = Math.min(0.92, Math.max(0.45, 0.42 + (distCueGhost + distObjPocket) / 1100));
          }
        }
      }

      if (bestScore < -500 && targetList[0]) {
        bestAngle = Math.atan2(targetList[0].y - cue.y, targetList[0].x - cue.x);
        bestPower = 0.78;
      }

      const jitter = (Math.random() - 0.5) * 0.035;
      aimAngleRef.current = bestAngle + jitter;
      strikeCueBall(aimAngleRef.current, bestPower);
    }, 680);

    return () => window.clearTimeout(timer);
  }, [ballInHand, isShooting, mode, strikeCueBall, turn, variant, winner]);

  // Main 60 FPS Canvas Physics + Rendering Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const syncOnlineIfNeeded = (params: {
      nextTurn: 1 | 2;
      nextGroups: { 1: BallGroup; 2: BallGroup };
      nextBallInHand: boolean;
      statusText: string;
      winPlayer: '' | '1' | '2';
      endReason: string;
    }) => {
      const online = activeOnlineGameRef.current;
      const user = firebaseUserRef.current;
      if (modeRef.current !== 'online' || !online || online.status !== 'active' || !user) return;
      const mySeat = online.p1Uid === user.uid ? 1 : online.p2Uid === user.uid ? 2 : null;
      if (mySeat !== turnRef.current) return;
      lastRemoteShotSyncedRef.current = online.shotCount + 1;
      void submitPoolShotState({
        game: online,
        turn: params.nextTurn,
        p1Group: params.nextGroups[1] ?? '',
        p2Group: params.nextGroups[2] ?? '',
        ballInHand: params.nextBallInHand,
        balls: ballsRef.current,
        statusText: params.statusText,
        winner: params.winPlayer,
        endReason: params.endReason,
      });
    };

    const finishTurnRules = () => {
      const balls = ballsRef.current;
      const track = shotTrackingRef.current;
      track.active = false;
      setIsShooting(false);

      const curVariant = variantRef.current;
      const shooter = turnRef.current;
      const opp: 1 | 2 = shooter === 1 ? 2 : 1;
      const curGroups = groupsRef.current;
      const online = activeOnlineGameRef.current;

      const p1Label =
        modeRef.current === 'online' && online
          ? online.p1Uid === online.hostUid
            ? online.hostName
            : online.guestName || 'Player 1'
          : modeRef.current === 'vs-ai'
            ? 'You'
            : 'Player 1';
      const p2Label =
        modeRef.current === 'online' && online
          ? online.p2Uid === online.hostUid
            ? online.hostName
            : online.guestName || 'Player 2'
          : modeRef.current === 'vs-ai'
            ? 'Pool Bot'
            : 'Player 2';

      const shooterName = shooter === 1 ? p1Label : p2Label;
      const oppName = opp === 1 ? p1Label : p2Label;

      const pottedNonCue = track.pottedThisTurn.filter((id) => id !== 0);
      const cue = balls.find((b) => b.id === 0)!;

      setPottedIds(balls.filter((b) => b.id !== 0 && b.potted).map((b) => b.id));
      if (shooter === 1 && pottedNonCue.length > 0) {
        const nextP1 = p1PotsRef.current + pottedNonCue.length;
        p1PotsRef.current = nextP1;
        setPlayer1MatchPots(nextP1);
      }

      // === TRICK SHOT RULES ===
      if (curVariant === 'trick-shot') {
        if (track.cueScratched) {
          cue.potted = false;
          cue.x = 228;
          cue.y = TABLE_H / 2;
          cue.vx = 0;
          cue.vy = 0;
          playPoolSound('foul', soundRef.current);
          setStatusBanner('Cue scratched! Placed back in kitchen — keep trying.');
          return;
        }
        const remaining = balls.filter((b) => b.id !== 0 && !b.potted);
        if (remaining.length === 0) {
          const preset =
            POOL_TRICK_SHOTS.find((p) => p.id === trickPresetRef.current) ?? POOL_TRICK_SHOTS[0];
          const shotsUsed = trickShotsRef.current;
          const stars = shotsUsed <= preset.parShots ? 3 : shotsUsed <= preset.parShots + 1 ? 2 : 1;
          const reason = `Cleared "${preset.title}" in ${shotsUsed} shot${shotsUsed === 1 ? '' : 's'} (Par ${preset.parShots})!`;
          setWinner({ player: 1, reason, stars });
          setStatusBanner(reason);
          playPoolSound('win', soundRef.current);
          const nextArcade = recordDailyProgress({
            addPoolBallsPotted: pottedNonCue.length,
            bonusXp: stars * 10,
          });
          setArcadeState(nextArcade);
          onStatsChange?.();
        } else {
          setStatusBanner(
            `${remaining.length} target ball${remaining.length === 1 ? '' : 's'} left · Aim & adjust English spin`
          );
        }
        return;
      }

      // === 9-BALL RULES ===
      if (curVariant === '9-ball') {
        // Compute what the lowest ball on the table WAS at the start of the shot:
        // Any ball potted this turn OR still unpotted was on the table at shot start
        let lowestAtShotStart: number | null = null;
        for (const b of balls) {
          if (b.id === 0) continue;
          const wasOnTable = !b.potted || pottedNonCue.includes(b.id);
          if (wasOnTable && (lowestAtShotStart === null || b.id < lowestAtShotStart)) {
            lowestAtShotStart = b.id;
          }
        }

        const pottedNine = pottedNonCue.includes(9);
        let foulReason: string | null = null;
        if (track.cueScratched) {
          foulReason = `${shooterName} scratched! ${oppName} gets Ball-in-Hand.`;
        } else if (track.firstHitId === null) {
          foulReason = `Foul: Cue ball missed all balls. ${oppName} gets Ball-in-Hand.`;
        } else if (lowestAtShotStart !== null && track.firstHitId !== lowestAtShotStart) {
          foulReason = `Foul: Must strike #${lowestAtShotStart} first! ${oppName} gets Ball-in-Hand.`;
        }

        if (foulReason) {
          // If 9-ball was pocketed on a foul shot, spot the 9-ball back on foot spot
          if (pottedNine) {
            const nineBall = balls.find((b) => b.id === 9);
            if (nineBall) {
              nineBall.potted = false;
              nineBall.x = 626;
              nineBall.y = TABLE_H / 2;
              nineBall.vx = 0;
              nineBall.vy = 0;
            }
          }
          if (cue.potted) {
            cue.potted = false;
            cue.x = 228;
            cue.y = TABLE_H / 2;
            cue.vx = 0;
            cue.vy = 0;
          }
          setPottedIds(balls.filter((b) => b.id !== 0 && b.potted).map((b) => b.id));
          playPoolSound('foul', soundRef.current);
          setTurn(opp);
          setBallInHand(true);
          setStatusBanner(foulReason);
          syncOnlineIfNeeded({
            nextTurn: opp,
            nextGroups: curGroups,
            nextBallInHand: true,
            statusText: foulReason,
            winPlayer: '',
            endReason: '',
          });
          return;
        }

        if (pottedNine) {
          const winReason = `${shooterName} pocketed the 9-ball legally to win!`;
          setWinner({ player: shooter, reason: winReason });
          setStatusBanner(winReason);
          playPoolSound('win', soundRef.current);
          const nextArcade = recordPoolMatchResult({
            wonVsAi: (modeRef.current === 'vs-ai' && shooter === 1) || (modeRef.current === 'online' && online?.p1Uid === firebaseUserRef.current?.uid && shooter === 1),
            ballsPotted: p1PotsRef.current,
          });
          setArcadeState(nextArcade);
          onStatsChange?.();
          syncOnlineIfNeeded({
            nextTurn: shooter,
            nextGroups: curGroups,
            nextBallInHand: false,
            statusText: winReason,
            winPlayer: shooter === 1 ? '1' : '2',
            endReason: winReason,
          });
          return;
        }

        const nextLowest = getLowestObjectBallId(balls);
        if (pottedNonCue.length > 0) {
          const banner = `${shooterName} sunk a ball — keep shooting (#${nextLowest ?? 9} next)`;
          setStatusBanner(banner);
          syncOnlineIfNeeded({
            nextTurn: shooter,
            nextGroups: curGroups,
            nextBallInHand: false,
            statusText: banner,
            winPlayer: '',
            endReason: '',
          });
        } else {
          const banner =
            modeRef.current === 'vs-ai'
              ? opp === 1
                ? `Your turn · Hit #${nextLowest ?? 9} first`
                : 'Pool Bot lining up 9-Ball shot…'
              : `${oppName}'s turn · Target #${nextLowest ?? 9}`;
          setTurn(opp);
          setStatusBanner(banner);
          syncOnlineIfNeeded({
            nextTurn: opp,
            nextGroups: curGroups,
            nextBallInHand: false,
            statusText: banner,
            winPlayer: '',
            endReason: '',
          });
        }
        return;
      }

      // === 8-BALL RULES ===
      const pottedEight = pottedNonCue.includes(8);
      if (pottedEight) {
        const myGroup = curGroups[shooter];
        const remainingMine = myGroup
          ? balls.some(
              (b) =>
                !b.potted &&
                b.id !== 0 &&
                b.id !== 8 &&
                (myGroup === 'solid' ? b.id <= 7 : b.id >= 9)
            )
          : true;

        const matchWinner = track.cueScratched || remainingMine ? opp : shooter;
        const winPlayerName = matchWinner === 1 ? p1Label : p2Label;
        const winReason = track.cueScratched
          ? `${shooterName} scratched on the 8-ball!`
          : remainingMine
            ? `${shooterName} sunk the 8-ball early!`
            : `${winPlayerName} sunk the 8-ball cleanly!`;
        setWinner({ player: matchWinner, reason: winReason });
        setStatusBanner(winReason);
        playPoolSound('win', soundRef.current);

        const nextArcade = recordPoolMatchResult({
          wonVsAi: modeRef.current === 'vs-ai' && matchWinner === 1,
          ballsPotted: p1PotsRef.current,
        });
        setArcadeState(nextArcade);
        onStatsChange?.();
        syncOnlineIfNeeded({
          nextTurn: matchWinner,
          nextGroups: curGroups,
          nextBallInHand: false,
          statusText: winReason,
          winPlayer: matchWinner === 1 ? '1' : '2',
          endReason: winReason,
        });
        return;
      }

      let activeGroups = { ...curGroups };
      if (!activeGroups[1] && !track.cueScratched) {
        const firstAssigned = pottedNonCue.find((id) => id !== 8);
        if (firstAssigned) {
          const isSolid = firstAssigned <= 7;
          activeGroups = {
            1: shooter === 1 ? (isSolid ? 'solid' : 'stripe') : isSolid ? 'stripe' : 'solid',
            2: shooter === 2 ? (isSolid ? 'solid' : 'stripe') : isSolid ? 'stripe' : 'solid',
          };
          setGroups(activeGroups);
        }
      }

      let foulReason: string | null = null;
      if (track.cueScratched) {
        foulReason = `${shooterName} scratched! ${oppName} gets Ball-in-Hand.`;
      } else if (track.firstHitId === null) {
        foulReason = `Foul: Cue ball missed all balls. ${oppName} gets Ball-in-Hand.`;
      } else if (activeGroups[shooter]) {
        const hitSolid = track.firstHitId <= 7;
        const hitStripe = track.firstHitId >= 9;
        const mustHitEight = !balls.some(
          (b) =>
            !b.potted &&
            b.id !== 0 &&
            b.id !== 8 &&
            (activeGroups[shooter] === 'solid' ? b.id <= 7 : b.id >= 9)
        );
        if (mustHitEight && track.firstHitId !== 8) {
          foulReason = `Foul: Must strike the 8-ball first. ${oppName} gets Ball-in-Hand.`;
        } else if (
          !mustHitEight &&
          ((activeGroups[shooter] === 'solid' && !hitSolid) ||
            (activeGroups[shooter] === 'stripe' && !hitStripe))
        ) {
          foulReason = `Foul: Struck opponent's ball first. ${oppName} gets Ball-in-Hand.`;
        }
      }

      if (foulReason) {
        if (cue.potted) {
          cue.potted = false;
          cue.x = 228;
          cue.y = TABLE_H / 2;
          cue.vx = 0;
          cue.vy = 0;
        }
        playPoolSound('foul', soundRef.current);
        setTurn(opp);
        setBallInHand(true);
        setStatusBanner(foulReason);
        syncOnlineIfNeeded({
          nextTurn: opp,
          nextGroups: activeGroups,
          nextBallInHand: true,
          statusText: foulReason,
          winPlayer: '',
          endReason: '',
        });
        return;
      }

      const shooterGroup = activeGroups[shooter];
      const pocketedOwn = pottedNonCue.some((id) =>
        shooterGroup ? (shooterGroup === 'solid' ? id <= 7 : id >= 9) : id !== 8
      );

      if (pocketedOwn) {
        const banner = `${shooterName} sunk a ball — keep shooting!`;
        setStatusBanner(banner);
        syncOnlineIfNeeded({
          nextTurn: shooter,
          nextGroups: activeGroups,
          nextBallInHand: false,
          statusText: banner,
          winPlayer: '',
          endReason: '',
        });
      } else {
        const banner =
          modeRef.current === 'vs-ai'
            ? opp === 1
              ? 'Your turn · Drag felt to aim'
              : 'Pool Bot lining up shot…'
            : `${oppName}'s turn`;
        setTurn(opp);
        setStatusBanner(banner);
        syncOnlineIfNeeded({
          nextTurn: opp,
          nextGroups: activeGroups,
          nextBallInHand: false,
          statusText: banner,
          winPlayer: '',
          endReason: '',
        });
      }
    };

    const stepPhysics = (subDt: number) => {
      const balls = ballsRef.current;
      const obstacles = obstaclesRef.current;
      const scale = subDt * 60;
      const friction = Math.pow(0.985, scale);
      const track = shotTrackingRef.current;

      for (const b of balls) {
        if (b.potted) continue;

        // Cue ball side English subtle curve while rolling fast
        if (b.id === 0 && Math.abs(track.spinX) > 0.08) {
          const spd = Math.hypot(b.vx, b.vy);
          if (spd > 2.2 && !track.spinAppliedOnHit) {
            const nx = -b.vy / spd;
            const ny = b.vx / spd;
            b.vx += nx * track.spinX * 0.019 * scale;
            b.vy += ny * track.spinX * 0.019 * scale;
          }
        }

        b.x += b.vx * scale;
        b.y += b.vy * scale;
        b.vx *= friction;
        b.vy *= friction;
        if (Math.hypot(b.vx, b.vy) < 0.045) {
          b.vx = 0;
          b.vy = 0;
        }

        // Pocket detection before rail bounce
        let sunk = false;
        for (const p of POCKETS) {
          if (Math.hypot(b.x - p.x, b.y - p.y) < p.r) {
            b.potted = true;
            b.vx = 0;
            b.vy = 0;
            sunk = true;
            if (b.id === 0) {
              track.cueScratched = true;
              playPoolSound('foul', soundRef.current);
            } else {
              track.pottedThisTurn.push(b.id);
              playPoolSound('pocket', soundRef.current);
            }
            break;
          }
        }
        if (sunk) continue;

        // Trick-shot obstacle bumper collisions
        for (const obs of obstacles) {
          if (obs.kind === 'circle') {
            const r = obs.r ?? 20;
            const dx = b.x - obs.x;
            const dy = b.y - obs.y;
            const dist = Math.hypot(dx, dy);
            const minD = BALL_R + r;
            if (dist > 0 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = obs.x + nx * minD;
              b.y = obs.y + ny * minD;
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= 1.84 * vn * nx;
                b.vy -= 1.84 * vn * ny;
                playPoolSound('cushion', soundRef.current, Math.min(1, Math.abs(vn) / 12));
              }
            }
          } else {
            const halfW = (obs.w ?? 40) * 0.5;
            const halfH = (obs.h ?? 40) * 0.5;
            const cx = Math.max(obs.x - halfW, Math.min(obs.x + halfW, b.x));
            const cy = Math.max(obs.y - halfH, Math.min(obs.y + halfH, b.y));
            const dx = b.x - cx;
            const dy = b.y - cy;
            const dist = Math.hypot(dx, dy);
            if (dist < BALL_R) {
              const nx = dist > 0.001 ? dx / dist : Math.abs(b.x - obs.x) > Math.abs(b.y - obs.y) ? Math.sign(b.x - obs.x) || 1 : 0;
              const ny = dist > 0.001 ? dy / dist : nx === 0 ? Math.sign(b.y - obs.y) || 1 : 0;
              b.x = cx + nx * BALL_R;
              b.y = cy + ny * BALL_R;
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= 1.84 * vn * nx;
                b.vy -= 1.84 * vn * ny;
                playPoolSound('cushion', soundRef.current, Math.min(1, Math.abs(vn) / 12));
              }
            }
          }
        }

        // Cushion bounces + English side-spin rebound kick
        const nearMidX = Math.abs(b.x - TABLE_W / 2) < 22;
        const nearCornerY = b.y < FELT_Y0 + 20 || b.y > FELT_Y1 - 20;
        const nearCornerX = b.x < FELT_X0 + 20 || b.x > FELT_X1 - 20;
        const englishKick = b.id === 0 ? track.spinX * 2.4 : 0;

        if (b.x - BALL_R < FELT_X0 && !nearCornerY) {
          b.x = FELT_X0 + BALL_R;
          b.vx = Math.abs(b.vx) * 0.84;
          b.vy -= englishKick;
          if (Math.abs(b.vx) > 0.7) playPoolSound('cushion', soundRef.current, Math.abs(b.vx) / 14);
        } else if (b.x + BALL_R > FELT_X1 && !nearCornerY) {
          b.x = FELT_X1 - BALL_R;
          b.vx = -Math.abs(b.vx) * 0.84;
          b.vy += englishKick;
          if (Math.abs(b.vx) > 0.7) playPoolSound('cushion', soundRef.current, Math.abs(b.vx) / 14);
        }

        if (b.y - BALL_R < FELT_Y0 && !nearMidX && !nearCornerX) {
          b.y = FELT_Y0 + BALL_R;
          b.vy = Math.abs(b.vy) * 0.84;
          b.vx += englishKick;
          if (Math.abs(b.vy) > 0.7) playPoolSound('cushion', soundRef.current, Math.abs(b.vy) / 14);
        } else if (b.y + BALL_R > FELT_Y1 && !nearMidX && !nearCornerX) {
          b.y = FELT_Y1 - BALL_R;
          b.vy = -Math.abs(b.vy) * 0.84;
          b.vx -= englishKick;
          if (Math.abs(b.vy) > 0.7) playPoolSound('cushion', soundRef.current, Math.abs(b.vy) / 14);
        }
      }

      // Elastic Ball-to-Ball Collisions + Topspin/Backspin Follow/Draw
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.potted) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.potted) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = BALL_R * 2;
          if (dist > 0 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const impact = dvx * nx + dvy * ny;
            if (impact > 0) {
              const restitution = 0.94;
              const impulse = impact * restitution;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;

              if (track.firstHitId === null) {
                if (a.id === 0) track.firstHitId = b.id;
                else if (b.id === 0) track.firstHitId = a.id;
              }

              // Apply Follow (Topspin) or Draw (Backspin) once upon cue's first object impact
              if (!track.spinAppliedOnHit && (a.id === 0 || b.id === 0)) {
                track.spinAppliedOnHit = true;
                const cueBall = a.id === 0 ? a : b;
                if (Math.abs(track.spinY) > 0.08) {
                  const dirX = Math.cos(track.shotAngle);
                  const dirY = Math.sin(track.shotAngle);
                  const spinImpulse = track.spinY * Math.min(8.5, track.shotSpeed * 0.45);
                  cueBall.vx += dirX * spinImpulse;
                  cueBall.vy += dirY * spinImpulse;
                }
              }

              if (impact > 0.45) {
                playPoolSound('clack', soundRef.current, Math.min(1, impact / 13));
              }
            }
          }
        }
      }
    };

    const drawTable = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = TABLE_W * dpr;
      const targetH = TABLE_H * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Outer Walnut Frame
      ctx.fillStyle = '#3B2314';
      ctx.beginPath();
      ctx.roundRect(0, 0, TABLE_W, TABLE_H, 22);
      ctx.fill();

      ctx.strokeStyle = '#6B4226';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(2, 2, TABLE_W - 4, TABLE_H - 4, 20);
      ctx.stroke();

      // Brass Corners
      ctx.fillStyle = '#C99A3B';
      const cornerPads = [
        [8, 8],
        [TABLE_W - 48, 8],
        [8, TABLE_H - 48],
        [TABLE_W - 48, TABLE_H - 48],
      ];
      for (const [cx, cy] of cornerPads) {
        ctx.beginPath();
        ctx.roundRect(cx, cy, 40, 40, 12);
        ctx.fill();
      }

      // Cushion Inner Lip
      ctx.fillStyle = feltThemeRef.current.lipHex;
      ctx.fillRect(FELT_X0 - 6, FELT_Y0 - 6, FELT_X1 - FELT_X0 + 12, FELT_Y1 - FELT_Y0 + 12);

      // Felt Surface
      const feltGrad = ctx.createRadialGradient(
        TABLE_W * 0.5,
        TABLE_H * 0.5,
        40,
        TABLE_W * 0.5,
        TABLE_H * 0.5,
        TABLE_W * 0.62
      );
      feltGrad.addColorStop(0, feltThemeRef.current.centerHex);
      feltGrad.addColorStop(0.65, feltThemeRef.current.midHex);
      feltGrad.addColorStop(1, feltThemeRef.current.edgeHex);
      ctx.fillStyle = feltGrad;
      ctx.fillRect(FELT_X0, FELT_Y0, FELT_X1 - FELT_X0, FELT_Y1 - FELT_Y0);

      // Head String & Foot Spot
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(228, FELT_Y0);
      ctx.lineTo(228, FELT_Y1);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.arc(626, TABLE_H / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Diamond Sights
      ctx.fillStyle = '#E5C07B';
      for (let i = 1; i <= 7; i++) {
        if (i === 4) continue;
        const sx = FELT_X0 + ((FELT_X1 - FELT_X0) * i) / 8;
        ctx.beginPath();
        ctx.arc(sx, RAIL_PAD * 0.45, 2.8, 0, Math.PI * 2);
        ctx.arc(sx, TABLE_H - RAIL_PAD * 0.45, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 1; i <= 3; i++) {
        const sy = FELT_Y0 + ((FELT_Y1 - FELT_Y0) * i) / 4;
        ctx.beginPath();
        ctx.arc(RAIL_PAD * 0.45, sy, 2.8, 0, Math.PI * 2);
        ctx.arc(TABLE_W - RAIL_PAD * 0.45, sy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6 Pockets
      for (const p of POCKETS) {
        ctx.fillStyle = '#090D0B';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#52341E';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Trick Shot Steel/Brass Obstacle Bumpers
      for (const obs of obstaclesRef.current) {
        ctx.save();
        if (obs.kind === 'circle') {
          const r = obs.r ?? 20;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.arc(obs.x + 2, obs.y + 3, r, 0, Math.PI * 2);
          ctx.fill();

          const g = ctx.createRadialGradient(obs.x - r * 0.3, obs.y - r * 0.3, 2, obs.x, obs.y, r);
          g.addColorStop(0, '#94A3B8');
          g.addColorStop(0.65, '#334155');
          g.addColorStop(1, '#0F172A');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#EAB308';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          const w = obs.w ?? 40;
          const h = obs.h ?? 40;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.roundRect(obs.x - w / 2 + 2, obs.y - h / 2 + 3, w, h, 6);
          ctx.fill();

          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.roundRect(obs.x - w / 2, obs.y - h / 2, w, h, 6);
          ctx.fill();
          ctx.strokeStyle = '#EAB308';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      const balls = ballsRef.current;
      const cue = balls[0];
      const online = activeOnlineGameRef.current;
      const uid = firebaseUserRef.current?.uid;
      const onlineSeat =
        online && uid ? (online.p1Uid === uid ? 1 : online.p2Uid === uid ? 2 : null) : null;

      const humanCanAim =
        !shotTrackingRef.current.active &&
        !winnerRef.current &&
        (modeRef.current === 'two-player' ||
          (modeRef.current === 'vs-ai' && turnRef.current === 1) ||
          (modeRef.current === 'online' &&
            online?.status === 'active' &&
            onlineSeat === turnRef.current));

      // Highlight lowest target ball in 9-Ball mode
      if (variantRef.current === '9-ball' && !winnerRef.current) {
        const lowestId = getLowestObjectBallId(balls);
        const lowestBall = lowestId !== null ? balls.find((b) => b.id === lowestId) : null;
        if (lowestBall && !lowestBall.potted) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(lowestBall.x, lowestBall.y, BALL_R + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (humanCanAim && cue && !cue.potted) {
        const dx = Math.cos(aimAngleRef.current);
        const dy = Math.sin(aimAngleRef.current);

        let bestT = 950;
        let hitBall: PoolBallState | null = null;

        for (const b of balls) {
          if (b.id === 0 || b.potted) continue;
          const ox = b.x - cue.x;
          const oy = b.y - cue.y;
          const proj = ox * dx + oy * dy;
          if (proj <= 0) continue;
          const perpSq = ox * ox + oy * oy - proj * proj;
          const rSum = BALL_R * 2;
          if (perpSq <= rSum * rSum) {
            const tHit = proj - Math.sqrt(Math.max(0, rSum * rSum - perpSq));
            if (tHit > 0 && tHit < bestT) {
              bestT = tHit;
              hitBall = b;
            }
          }
        }

        if (dx > 0.001) bestT = Math.min(bestT, (FELT_X1 - BALL_R - cue.x) / dx);
        if (dx < -0.001) bestT = Math.min(bestT, (FELT_X0 + BALL_R - cue.x) / dx);
        if (dy > 0.001) bestT = Math.min(bestT, (FELT_Y1 - BALL_R - cue.y) / dy);
        if (dy < -0.001) bestT = Math.min(bestT, (FELT_Y0 + BALL_R - cue.y) / dy);

        const gx = cue.x + dx * bestT;
        const gy = cue.y + dy * bestT;

        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cue.x, cue.y);
        ctx.lineTo(gx, gy);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(gx, gy, BALL_R, 0, Math.PI * 2);
        ctx.stroke();

        if (hitBall) {
          const ndx = hitBall.x - gx;
          const ndy = hitBall.y - gy;
          const nLen = Math.hypot(ndx, ndy) || 1;
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(hitBall.x, hitBall.y);
          ctx.lineTo(hitBall.x + (ndx / nLen) * 58, hitBall.y + (ndy / nLen) * 58);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Balls
      for (const b of balls) {
        if (b.potted) continue;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(b.x + 2.5, b.y + 3.2, BALL_R, BALL_R * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();

        const baseColor = BALL_COLORS[b.id] ?? '#FFFFFF';
        const isStripe = b.id >= 9;

        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.clip();

        if (isStripe) {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(b.x - BALL_R, b.y - BALL_R, BALL_R * 2, BALL_R * 2);
          ctx.fillStyle = baseColor;
          ctx.fillRect(b.x - BALL_R, b.y - BALL_R * 0.56, BALL_R * 2, BALL_R * 1.12);
        } else {
          ctx.fillStyle = baseColor;
          ctx.fillRect(b.x - BALL_R, b.y - BALL_R, BALL_R * 2, BALL_R * 2);
        }

        if (b.id !== 0) {
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R * 0.44, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(b.id), b.x, b.y + 0.5);
        } else if (Math.abs(spinRef.current.x) > 0.05 || Math.abs(spinRef.current.y) > 0.05) {
          // Live English spin contact point indicator on cue ball
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.arc(
            b.x + spinRef.current.x * BALL_R * 0.48,
            b.y - spinRef.current.y * BALL_R * 0.48,
            2.3,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        const spec = ctx.createRadialGradient(
          b.x - BALL_R * 0.35,
          b.y - BALL_R * 0.38,
          1,
          b.x,
          b.y,
          BALL_R
        );
        spec.addColorStop(0, 'rgba(255,255,255,0.62)');
        spec.addColorStop(0.35, 'rgba(255,255,255,0.08)');
        spec.addColorStop(1, 'rgba(0,0,0,0.28)');
        ctx.fillStyle = spec;
        ctx.fillRect(b.x - BALL_R, b.y - BALL_R, BALL_R * 2, BALL_R * 2);
        ctx.restore();
      }

      // Active Cue Stick
      if (humanCanAim && cue && !cue.potted) {
        const cueStyle = cueStyleRef.current;
        const pullback =
          18 + (cuePullUiRef.current > 0 ? cuePullUiRef.current : powerRef.current * 24);
        const angle = aimAngleRef.current;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        const tipX = cue.x - cosA * pullback;
        const tipY = cue.y - sinA * pullback;
        const midX = tipX - cosA * 105;
        const midY = tipY - sinA * 105;
        const buttX = tipX - cosA * 225;
        const buttY = tipY - sinA * 225;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = cueStyle.shaftColor;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(midX, midY);
        ctx.stroke();

        ctx.strokeStyle = cueStyle.buttColor;
        ctx.lineWidth = 7.2;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(buttX, buttY);
        ctx.stroke();

        ctx.strokeStyle = cueStyle.inlayColor;
        ctx.lineWidth = 7.4;
        ctx.beginPath();
        ctx.moveTo(midX - cosA * 12, midY - sinA * 12);
        ctx.lineTo(midX - cosA * 26, midY - sinA * 26);
        ctx.stroke();

        ctx.strokeStyle = cueStyle.ferruleColor;
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - cosA * 6, tipY - sinA * 6);
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.032, Math.max(0.002, (now - lastTime) / 1000));
      lastTime = now;

      if (shotTrackingRef.current.active) {
        const subSteps = 3;
        for (let s = 0; s < subSteps; s++) {
          stepPhysics(dt / subSteps);
        }
        const anyMoving = ballsRef.current.some(
          (b) => !b.potted && (Math.abs(b.vx) > 0.01 || Math.abs(b.vy) > 0.01)
        );
        if (!anyMoving) {
          finishTurnRules();
        }
      }

      drawTable();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onStatsChange]);

  const canvasToTable = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: TABLE_W / 2, y: TABLE_H / 2 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * TABLE_W,
      y: ((clientY - rect.top) / rect.height) * TABLE_H,
    };
  }, []);

  const canHumanAct =
    !isShooting &&
    !winner &&
    (mode === 'two-player' ||
      (mode === 'vs-ai' && turn === 1) ||
      (mode === 'online' && activeOnlineGame?.status === 'active' && myOnlineSeat === turn));

  const triggerPoolHaptic = useCallback((ms = 8) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore
      }
    }
  }, []);

  const startFineAimHold = (deltaRad: number) => {
    if (!canHumanAct || ballInHand) return;
    if (fineAimIntervalRef.current) window.clearInterval(fineAimIntervalRef.current);
    aimAngleRef.current += deltaRad;
    triggerPoolHaptic(5);
    fineAimIntervalRef.current = window.setInterval(() => {
      aimAngleRef.current += deltaRad * 0.7;
    }, 36);
  };

  const stopFineAimHold = () => {
    if (fineAimIntervalRef.current) {
      window.clearInterval(fineAimIntervalRef.current);
      fineAimIntervalRef.current = null;
    }
  };

  useEffect(() => stopFineAimHold, []);

  const handleTablePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canHumanAct) return;
    e.preventDefault();
    const pos = canvasToTable(e.clientX, e.clientY);

    if (ballInHand) {
      const clampedX = Math.max(FELT_X0 + BALL_R + 2, Math.min(FELT_X1 - BALL_R - 2, pos.x));
      const clampedY = Math.max(FELT_Y0 + BALL_R + 2, Math.min(FELT_Y1 - BALL_R - 2, pos.y));
      const overlaps = ballsRef.current.some(
        (b) => b.id !== 0 && !b.potted && Math.hypot(b.x - clampedX, b.y - clampedY) < BALL_R * 2.15
      );
      if (!overlaps) {
        const cue = ballsRef.current[0];
        cue.x = clampedX;
        cue.y = clampedY;
        cue.potted = false;
        cue.vx = 0;
        cue.vy = 0;
        setBallInHand(false);
        triggerPoolHaptic(10);
        setStatusBanner('Cue ball placed · Drag to aim, then Strike');
      }
      return;
    }

    const cue = ballsRef.current[0];
    const pointerAngle = Math.atan2(pos.y - cue.y, pos.x - cue.x);
    dragAimRef.current = { active: true, prevAngle: pointerAngle };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!precisionAim) {
      aimAngleRef.current = pointerAngle;
    }
  };

  const handleTablePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAimRef.current.active || !canHumanAct) return;
    const pos = canvasToTable(e.clientX, e.clientY);
    const cue = ballsRef.current[0];
    const nextAngle = Math.atan2(pos.y - cue.y, pos.x - cue.x);
    if (precisionAim) {
      let diff = nextAngle - dragAimRef.current.prevAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      aimAngleRef.current += diff * 0.35;
      dragAimRef.current.prevAngle = nextAngle;
    } else {
      aimAngleRef.current = nextAngle;
      dragAimRef.current.prevAngle = nextAngle;
    }
  };

  const handleTablePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragAimRef.current.active) return;
    dragAimRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const updateSpinFromPointer = useCallback((clientX: number, clientY: number) => {
    const pad = spinPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width * 0.42;
    let dx = (clientX - cx) / radius;
    let dy = -(clientY - cy) / radius;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    setSpin({ x: Number(dx.toFixed(2)), y: Number(dy.toFixed(2)) });
  }, []);

  const handlePullDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canHumanAct || ballInHand) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    powerSliderDragRef.current = {
      active: true,
      startX: e.clientX,
      currentPower: 0.25,
    };
    cuePullUiRef.current = 12;
    setSliderPullPct(25);
  };

  const handlePullMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!powerSliderDragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0.15, Math.min(1, (e.clientX - rect.left) / rect.width));
    powerSliderDragRef.current.currentPower = ratio;
    powerRef.current = ratio;
    cuePullUiRef.current = ratio * 34;
    setPowerPct(Math.round(ratio * 100));
    setSliderPullPct(Math.round(ratio * 100));
  };

  const handlePullUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!powerSliderDragRef.current.active) return;
    const finalPower = powerSliderDragRef.current.currentPower;
    powerSliderDragRef.current.active = false;
    cuePullUiRef.current = 0;
    setSliderPullPct(0);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    triggerPoolHaptic(12);
    strikeCueBall(aimAngleRef.current, finalPower);
  };

  const handleSelectCue = (cueId: string) => {
    const unlocked = isItemUnlocked(arcadeState, 'pool-cue', cueId);
    if (!unlocked) {
      const def = ARCADE_UNLOCKABLES.find(
        (u) => u.category === 'pool-cue' && u.targetId === cueId
      );
      if (def) {
        const res = unlockArcadeItem(def.id);
        setArcadeState(res.state);
        if (!res.ok) {
          setUnlockNote(res.error ?? 'Earn XP from Daily Challenges or matches.');
          return;
        }
        setUnlockNote(`Unlocked ${def.name}!`);
        onStatsChange?.();
      }
    } else {
      setUnlockNote(null);
    }
    setCueStyleId(cueId);
    setArcadeState(selectPoolCue(cueId));
  };

  const handleSelectFelt = (feltId: string) => {
    const unlocked = isItemUnlocked(arcadeState, 'pool-felt', feltId);
    if (!unlocked) {
      const def = ARCADE_UNLOCKABLES.find(
        (u) => u.category === 'pool-felt' && u.targetId === feltId
      );
      if (def) {
        const res = unlockArcadeItem(def.id);
        setArcadeState(res.state);
        if (!res.ok) {
          setUnlockNote(res.error ?? 'Earn XP from Daily Challenges or matches.');
          return;
        }
        setUnlockNote(`Unlocked ${def.name}!`);
        onStatsChange?.();
      }
    } else {
      setUnlockNote(null);
    }
    setFeltThemeId(feltId);
    setArcadeState(selectPoolFelt(feltId));
  };

  useEffect(() => {
    const handleXpChanged = () => {
      const nextState = loadArcadeState();
      setArcadeState(nextState);
      setCueStyleId(nextState.poolStats.selectedCueId);
      setFeltThemeId(nextState.poolStats.selectedFeltId ?? POOL_FELT_THEMES[0].id);
    };
    window.addEventListener(ARCADE_XP_CHANGED_EVENT, handleXpChanged);
    return () => window.removeEventListener(ARCADE_XP_CHANGED_EVENT, handleXpChanged);
  }, []);

  // Online Room Actions
  const poolBannedNow = isBanActive(activeBan);
  const poolMatchmakingBlocked = poolBannedNow || multiplayerFrozen;

  useEffect(() => {
    if (adminNicknameOverride) {
      setOnlineNickname(adminNicknameOverride);
    }
  }, [adminNicknameOverride]);

  const ensureAuthUser = async (): Promise<User | null> => {
    if (poolBannedNow) {
      setOnlineError(`Online access suspended: ${activeBan?.reason || 'Moderator action'}`);
      return null;
    }
    if (auth.currentUser) {
      if (auth.currentUser.isAnonymous && !guestPlayEnabled) {
        setOnlineError('Guest online play is paused by an administrator. Sign in with Google first.');
        return null;
      }
      return auth.currentUser;
    }
    if (!guestPlayEnabled) {
      setOnlineError('Guest online play is paused by an administrator. Sign in with Google first.');
      return null;
    }
    try {
      const guest = await signInGuestAnonymously();
      setFirebaseUser(guest);
      const nick = await loadUserNickname(guest);
      setOnlineNickname(nick);
      return guest;
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Unable to sign in for online play.');
      return null;
    }
  };

  const handleCreateOnlineRoom = async () => {
    if (poolBannedNow) {
      setOnlineError(`Online access suspended: ${activeBan?.reason || 'Moderator action'}`);
      return;
    }
    if (multiplayerFrozen) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    if (onlineVisibility === 'public' && !publicLobbiesEnabled) {
      setOnlineError('Public Pool lobbies are paused by an administrator. Use Invite Link Only.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const user = await ensureAuthUser();
      if (!user) return;
      await saveUserNickname(user, onlineNickname);
      const roomMode: OnlinePoolMode = variant === '9-ball' ? '9-ball' : '8-ball';
      const initialBalls = roomMode === '9-ball' ? createNineBallRack() : createEightBallRack();
      ballsRef.current = initialBalls;
      obstaclesRef.current = [];
      lastRemoteShotSyncedRef.current = 0;
      const room = await createOnlinePoolRoom({
        user,
        nickname: onlineNickname,
        visibility: onlineVisibility,
        mode: roomMode,
        initialBalls,
      });
      setActiveOnlineGame(room);
      setVariant(roomMode);
      setTurn(1);
      setGroups({ 1: null, 2: null });
      setBallInHand(false);
      setWinner(null);
      setPottedIds([]);
      setStatusBanner(room.lastStatusText);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create pool room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinOnlineRoom = async (code: string) => {
    if (poolBannedNow) {
      setOnlineError(`Online access suspended: ${activeBan?.reason || 'Moderator action'}`);
      return;
    }
    if (multiplayerFrozen) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    const clean = sanitizeRoomCode(code);
    if (clean.length < 4) {
      setOnlineError('Enter a valid 6-character room code.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const user = await ensureAuthUser();
      if (!user) return;
      await saveUserNickname(user, onlineNickname);
      lastRemoteShotSyncedRef.current = -1;
      const room = await joinOnlinePoolRoom(clean, user, onlineNickname);
      setActiveOnlineGame(room);
      setVariant(room.mode);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join pool room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleCancelOnlineRoom = async () => {
    if (!activeOnlineGame) return;
    setOnlineBusy(true);
    try {
      await cancelOnlinePoolRoom(activeOnlineGame.id);
      setActiveOnlineGame(null);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to close room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleForfeitOnline = async () => {
    if (!activeOnlineGame || !myOnlineSeat) return;
    const oppSeat: '1' | '2' = myOnlineSeat === 1 ? '2' : '1';
    const leaverName = myOnlineSeat === 1 ? activeOnlineGame.hostName : activeOnlineGame.guestName;
    try {
      await forfeitOnlinePoolRoom({
        gameId: activeOnlineGame.id,
        winner: oppSeat,
        reason: `${leaverName || `Player ${myOnlineSeat}`} conceded the rack.`,
      });
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Forfeit failed.');
    }
  };

  const handleCopyInvite = async () => {
    if (!activeOnlineGame) return;
    try {
      await navigator.clipboard.writeText(buildPoolInviteUrl(activeOnlineGame.id));
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const pottedSolids = useMemo(() => pottedIds.filter((id) => id >= 1 && id <= 7), [pottedIds]);
  const pottedStripes = useMemo(() => pottedIds.filter((id) => id >= 9), [pottedIds]);
  const lowestNineTarget = useMemo(() => {
    if (variant !== '9-ball') return null;
    for (let id = 1; id <= 9; id++) {
      if (!pottedIds.includes(id)) return id;
    }
    return 9;
  }, [pottedIds, variant]);

  const activeTrickPreset = useMemo(
    () => POOL_TRICK_SHOTS.find((p) => p.id === trickPresetId) ?? POOL_TRICK_SHOTS[0],
    [trickPresetId]
  );

  const activeTurnLabel = useMemo(() => {
    if (variant === 'trick-shot') return `Shot ${trickShotsTaken + 1} (Par ${activeTrickPreset.parShots})`;
    if (mode === 'online' && activeOnlineGame) {
      if (activeOnlineGame.status === 'open') return 'Waiting for opponent';
      return myOnlineSeat === turn ? 'Your Turn' : "Opponent's Turn";
    }
    return mode === 'vs-ai' ? (turn === 1 ? 'Your Turn' : 'Pool Bot') : `Player ${turn}`;
  }, [activeOnlineGame, activeTrickPreset.parShots, mode, myOnlineSeat, trickShotsTaken, turn, variant]);

  const spinLabel = useMemo(() => {
    const parts: string[] = [];
    if (spin.y > 0.25) parts.push('Follow');
    else if (spin.y < -0.25) parts.push('Draw');
    if (spin.x > 0.25) parts.push('Right');
    else if (spin.x < -0.25) parts.push('Left');
    return parts.length > 0 ? parts.join(' + ') : 'Center';
  }, [spin]);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              {onBackToHub && (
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
              <span>Pool 2.0 Billiards</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {arcadeState.poolStats.wins} Wins · {arcadeState.poolStats.ballsPotted} Potted
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              {variant === '9-ball'
                ? 'SquareEight 9-Ball Pool'
                : variant === 'trick-shot'
                  ? 'Trick Shot Challenge'
                  : 'SquareEight 8-Ball Pool'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Game Rules Type Switcher */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 dark:bg-stone-800 p-1">
              {(
                [
                  { id: '8-ball', label: '8-Ball' },
                  { id: '9-ball', label: '9-Ball' },
                  { id: 'trick-shot', label: 'Trick Shots' },
                ] as { id: PoolRulesVariant; label: string }[]
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setActiveOnlineGame(null);
                    resetRack(v.id, mode, trickPresetId);
                  }}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    variant === v.id
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {/* Opponent Switcher (hidden in solo Trick Shot) */}
            {variant !== 'trick-shot' && (
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 dark:bg-stone-800 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveOnlineGame(null);
                    resetRack(variant, 'vs-ai', trickPresetId);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'vs-ai'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Bot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOnlineGame(null);
                    resetRack(variant, 'two-player', trickPresetId);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'two-player'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>2P</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetRack(variant, 'online', trickPresetId);
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'online'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Online</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => resetRack(variant, mode, trickPresetId)}
              disabled={mode === 'online' && activeOnlineGame?.status === 'active'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-Rack</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Full</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Fullscreen</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Main Table + Side Console */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        {/* Table Column */}
        <div
          ref={poolFullscreenRef}
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 flex flex-col justify-between gap-2.5 overflow-y-auto bg-stone-100 dark:bg-stone-950 p-3 sm:p-5'
              : 'space-y-3'
          }
        >
          {isFullscreen && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2">
              <span className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                Pool 2.0 · {variant.toUpperCase()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => resetRack(variant, mode, trickPresetId)}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Re-Rack</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 whitespace-nowrap"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Fullscreen</span>
                </button>
              </div>
            </div>
          )}

          {/* Match Status Strip */}
          {variant === 'trick-shot' ? (
            <div
              className={`rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5 flex items-center justify-between text-xs ${
                isFullscreen ? 'mx-auto w-full max-w-[1100px]' : ''
              }`}
            >
              <div>
                <div className="font-semibold text-stone-900 dark:text-stone-100">
                  {activeTrickPreset.title}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400">
                  {activeTrickPreset.hint}
                </div>
              </div>
              <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                Shots {trickShotsTaken} / Par {activeTrickPreset.parShots}
              </div>
            </div>
          ) : (() => {
            const p1Uid =
              mode === 'online' && activeOnlineGame
                ? activeOnlineGame.hostUid
                : mode === 'vs-ai'
                  ? firebaseUser?.uid ?? null
                  : null;
            const p2Uid =
              mode === 'online' && activeOnlineGame
                ? activeOnlineGame.guestUid
                : null;
            const p1Badge = p1Uid ? staffBadges.get(p1Uid) ?? null : null;
            const p2Badge = p2Uid ? staffBadges.get(p2Uid) ?? null : null;
            return (
            <div className={`grid grid-cols-2 gap-2.5 ${isFullscreen ? 'mx-auto w-full max-w-[1100px]' : ''}`}>
              <div
                className={`rounded-lg border px-3 py-2 flex items-center justify-between text-xs ${
                  p1Badge
                    ? `${getStaffTileClasses(p1Badge)} ${turn === 1 && !winner ? 'ring-2 ring-emerald-500/60' : ''}`
                    : turn === 1 && !winner
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
                    <span className="truncate">
                      {mode === 'online' && activeOnlineGame
                        ? activeOnlineGame.hostName || 'Player 1'
                        : mode === 'vs-ai'
                          ? 'You (P1)'
                          : 'Player 1'}
                    </span>
                    <StaffBadge badge={p1Badge} size="xs" />
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    {variant === '9-ball'
                      ? `Target #${lowestNineTarget ?? 9}`
                      : groups[1]
                        ? groups[1] === 'solid'
                          ? 'Solids (1–7)'
                          : 'Stripes (9–15)'
                        : 'Open Table'}
                  </div>
                </div>
                <div className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {variant === '9-ball'
                    ? `${pottedIds.length}/9`
                    : groups[1]
                      ? `${(groups[1] === 'solid' ? pottedSolids : pottedStripes).length}/7`
                      : '—'}
                </div>
              </div>

              <div
                className={`rounded-lg border px-3 py-2 flex items-center justify-between text-xs ${
                  p2Badge
                    ? `${getStaffTileClasses(p2Badge)} ${turn === 2 && !winner ? 'ring-2 ring-amber-500/60' : ''}`
                    : turn === 2 && !winner
                    ? 'border-amber-600 dark:border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
                    <span className="truncate">
                      {mode === 'online' && activeOnlineGame
                        ? activeOnlineGame.guestName || 'Waiting…'
                        : mode === 'vs-ai'
                          ? 'Pool Bot (P2)'
                          : 'Player 2'}
                    </span>
                    <StaffBadge badge={p2Badge} size="xs" />
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    {variant === '9-ball'
                      ? `Target #${lowestNineTarget ?? 9}`
                      : groups[2]
                        ? groups[2] === 'solid'
                          ? 'Solids (1–7)'
                          : 'Stripes (9–15)'
                        : 'Open Table'}
                  </div>
                </div>
                <div className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {variant === '9-ball'
                    ? `${pottedIds.length}/9`
                    : groups[2]
                      ? `${(groups[2] === 'solid' ? pottedSolids : pottedStripes).length}/7`
                      : '—'}
                </div>
              </div>
            </div>
            );
          })()}

          {/* 2:1 High-DPI Billiards Canvas */}
          <div
            className={`relative overflow-hidden rounded-2xl border border-stone-300 dark:border-stone-800 bg-stone-950 shadow-sm ${
              isFullscreen ? 'mx-auto w-full max-w-[min(100%,calc((100dvh-250px)*2))]' : 'w-full'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handleTablePointerDown}
              onPointerMove={handleTablePointerMove}
              onPointerUp={handleTablePointerUp}
              onPointerCancel={handleTablePointerUp}
              className="block w-full aspect-[2/1] touch-none select-none cursor-crosshair"
            />

            {winner && (
              <div className="absolute inset-0 flex items-center justify-center bg-stone-950/75 p-4">
                <div className="w-full max-w-sm rounded-xl border border-emerald-500/50 bg-stone-900 p-5 text-center text-white space-y-3 animate-chess-modal">
                  <Trophy className="w-8 h-8 mx-auto text-amber-400" />
                  {winner.stars && (
                    <div className="flex items-center justify-center gap-1">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-5 h-5 ${
                            s <= winner.stars!
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-stone-600'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <h2 className="font-display text-xl font-bold">
                    {variant === 'trick-shot'
                      ? 'Trick Shot Cleared!'
                      : mode === 'vs-ai'
                        ? winner.player === 1
                          ? 'You Win!'
                          : 'Pool Bot Wins'
                        : mode === 'online' && activeOnlineGame
                          ? winner.player === 1
                            ? `${activeOnlineGame.hostName} Wins!`
                            : `${activeOnlineGame.guestName || 'Opponent'} Wins!`
                          : `Player ${winner.player} Wins!`}
                  </h2>
                  <p className="text-xs text-stone-300">{winner.reason}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'online') {
                        setActiveOnlineGame(null);
                      }
                      resetRack(variant, mode === 'online' ? 'online' : mode, trickPresetId);
                    }}
                    className="w-full rounded-lg bg-emerald-600 py-2.5 px-4 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                  >
                    {variant === 'trick-shot' ? 'Replay Trick Shot' : 'Play Another Rack'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Shot Control Deck + Cue Spin English Pad */}
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-stone-700 dark:text-stone-300 truncate">
                {statusBanner}
              </span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                {activeTurnLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto] gap-3 items-center">
              {/* Interactive Cue Ball Spin English Pad */}
              <div className="flex items-center gap-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/60 px-2.5 py-2">
                <div
                  ref={spinPadRef}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    spinDragRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateSpinFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (spinDragRef.current) updateSpinFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    spinDragRef.current = false;
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                  }}
                  title="Drag to set Cue Spin (Topspin / Backspin / Side English)"
                  className="relative h-12 w-12 shrink-0 rounded-full border-2 border-stone-300 dark:border-stone-600 bg-gradient-to-br from-white via-stone-100 to-stone-300 shadow-inner cursor-crosshair touch-none"
                >
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-stone-400/35" />
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-stone-400/35" />
                  <div
                    className="pointer-events-none absolute h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${50 + spin.x * 38}%`,
                      top: `${50 - spin.y * 38}%`,
                    }}
                  />
                </div>
                <div className="min-w-[82px] space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Cue Spin
                  </div>
                  <div className="font-mono text-[11px] font-bold text-stone-900 dark:text-stone-100">
                    {spinLabel}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpin({ x: 0, y: 0 })}
                    className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Center
                  </button>
                </div>
              </div>

              {/* Touch-Friendly Drag & Release Cue Power Strip */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                  <span>Drag & Release Cue Strip to Strike</span>
                  <span className="font-mono font-semibold tabular-nums text-stone-800 dark:text-stone-200">
                    Power {sliderPullPct > 0 ? sliderPullPct : powerPct}%
                  </span>
                </div>
                <div
                  onPointerDown={handlePullDown}
                  onPointerMove={handlePullMove}
                  onPointerUp={handlePullUp}
                  onPointerCancel={handlePullUp}
                  className={`relative h-11 w-full rounded-xl border touch-none select-none overflow-hidden cursor-ew-resize flex items-center px-3 ${
                    canHumanAct && !ballInHand
                      ? 'border-emerald-600/40 bg-stone-100 dark:bg-stone-800'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-100/60 dark:bg-stone-800/40 opacity-50 pointer-events-none'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-emerald-600/30 transition-[width] duration-75"
                    style={{ width: `${sliderPullPct > 0 ? sliderPullPct : powerPct}%` }}
                  />
                  <span className="relative z-10 text-xs font-semibold text-stone-800 dark:text-stone-200">
                    {ballInHand
                      ? 'Tap Table Felt First to Place Cue Ball'
                      : sliderPullPct > 0
                        ? `Release to Strike (${sliderPullPct}%)`
                        : 'Slide Across & Release to Shoot'}
                  </span>
                </div>
              </div>

              {/* Fine Aim, Precision Toggle & Direct Strike Button */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPrecisionAim((p) => !p)}
                  title="Precision Aim slows table drag sensitivity to 0.35x"
                  className={`h-11 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap touch-none select-none ${
                    precisionAim
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                  }`}
                >
                  Fine {precisionAim ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  disabled={!canHumanAct || ballInHand}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startFineAimHold(-0.015);
                  }}
                  onPointerUp={stopFineAimHold}
                  onPointerCancel={stopFineAimHold}
                  onPointerLeave={stopFineAimHold}
                  title="Hold to fine aim left"
                  className="h-11 min-w-[44px] px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-mono font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 active:bg-stone-200 dark:active:bg-stone-600 disabled:opacity-40 touch-none select-none"
                >
                  ↺
                </button>
                <button
                  type="button"
                  disabled={!canHumanAct || ballInHand}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    startFineAimHold(0.015);
                  }}
                  onPointerUp={stopFineAimHold}
                  onPointerCancel={stopFineAimHold}
                  onPointerLeave={stopFineAimHold}
                  title="Hold to fine aim right"
                  className="h-11 min-w-[44px] px-3 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-mono font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 active:bg-stone-200 dark:active:bg-stone-600 disabled:opacity-40 touch-none select-none"
                >
                  ↻
                </button>
                <button
                  type="button"
                  disabled={!canHumanAct || ballInHand}
                  onClick={() => {
                    triggerPoolHaptic(12);
                    strikeCueBall(aimAngleRef.current, powerRef.current);
                  }}
                  className="h-11 flex-1 sm:flex-none px-5 rounded-lg bg-emerald-700 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40 transition-colors whitespace-nowrap touch-none select-none"
                >
                  Strike ({powerPct}%)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Mode Context, Online Room / Trick Presets, Rack Tracker & Cue Locker */}
        <aside className="space-y-4">
          {/* Online Multiplayer Pool Panel */}
          {mode === 'online' && variant !== 'trick-shot' && (
            <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                    Online Pool Room
                  </h2>
                </div>
                <span className="font-mono text-[10px] uppercase text-stone-500 dark:text-stone-400">
                  {variant}
                </span>
              </div>

              {onlineError && (
                <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] text-rose-700 dark:text-rose-300">
                  {onlineError}
                </div>
              )}

              {activeOnlineGame ? (
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-stone-500 dark:text-stone-400">
                        Room Code
                      </span>
                      <span className="font-mono text-sm font-bold tracking-wider text-stone-900 dark:text-stone-100">
                        {activeOnlineGame.id}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-500 dark:text-stone-400">Players</span>
                      <span className="inline-flex flex-wrap items-center gap-1 font-medium text-stone-800 dark:text-stone-200">
                        <span>{activeOnlineGame.hostName}</span>
                        <StaffBadge
                          badge={activeOnlineGame.hostUid ? staffBadges.get(activeOnlineGame.hostUid) ?? null : null}
                          size="xs"
                        />
                        <span className="text-stone-400">vs</span>
                        <span>{activeOnlineGame.guestName || 'Open Seat'}</span>
                        <StaffBadge
                          badge={activeOnlineGame.guestUid ? staffBadges.get(activeOnlineGame.guestUid) ?? null : null}
                          size="xs"
                        />
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700"
                      >
                        {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedCode ? 'Copied Link' : 'Copy Invite Link'}</span>
                      </button>
                      {activeOnlineGame.status === 'open' ? (
                        <button
                          type="button"
                          onClick={handleCancelOnlineRoom}
                          disabled={onlineBusy}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Close</span>
                        </button>
                      ) : activeOnlineGame.status === 'active' ? (
                        <button
                          type="button"
                          onClick={handleForfeitOnline}
                          className="rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                        >
                          Forfeit
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveOnlineGame(null)}
                          className="rounded-md bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Leave
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {poolBannedNow && (
                    <div className="rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-[11px] text-rose-900 dark:text-rose-200">
                      Multiplayer suspended: {activeBan?.reason}
                    </div>
                  )}
                  {!poolBannedNow && multiplayerFrozen && (
                    <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                      Multiplayer matchmaking is temporarily frozen by an administrator.
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                      Nickname
                    </label>
                    <input
                      type="text"
                      value={onlineNickname}
                      maxLength={32}
                      onChange={(e) => setOnlineNickname(e.target.value)}
                      placeholder="Your table name"
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 dark:bg-stone-800 p-1">
                    <button
                      type="button"
                      onClick={() => setOnlineVisibility('public')}
                      className={`rounded-md py-1 text-[11px] font-semibold ${
                        onlineVisibility === 'public'
                          ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Public Lobby
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlineVisibility('link')}
                      className={`rounded-md py-1 text-[11px] font-semibold ${
                        onlineVisibility === 'link'
                          ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Invite Link Only
                    </button>
                  </div>

                  {!publicLobbiesEnabled && onlineVisibility === 'public' && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Public Pool lobbies are paused. Switch to Invite Link Only.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleCreateOnlineRoom}
                    disabled={
                      onlineBusy ||
                      poolMatchmakingBlocked ||
                      (onlineVisibility === 'public' && !publicLobbiesEnabled)
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 py-2 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {onlineBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>
                      {poolBannedNow
                        ? 'Multiplayer Suspended'
                        : multiplayerFrozen
                          ? 'Matchmaking Frozen'
                          : `Create ${variant === '9-ball' ? '9-Ball' : '8-Ball'} Table`}
                    </span>
                  </button>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Room Code"
                      maxLength={12}
                      className="flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 font-mono text-xs text-stone-900 dark:text-stone-100 uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => handleJoinOnlineRoom(joinCodeInput)}
                      disabled={onlineBusy || poolMatchmakingBlocked}
                      className="rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-200 dark:hover:bg-stone-700 disabled:opacity-40"
                    >
                      Join
                    </button>
                  </div>

                  {openLobbyRooms.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-stone-200/80 dark:border-stone-800">
                      <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                        Open Tables ({openLobbyRooms.length})
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {openLobbyRooms.map((r) => {
                          const hostBadge = r.hostUid ? staffBadges.get(r.hostUid) ?? null : null;
                          return (
                          <button
                            key={r.id}
                            type="button"
                            disabled={onlineBusy || poolMatchmakingBlocked}
                            onClick={() => handleJoinOnlineRoom(r.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] disabled:opacity-50 ${
                              hostBadge
                                ? getStaffTileClasses(hostBadge)
                                : 'border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/50 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-stone-800 dark:text-stone-100 truncate">
                                {r.hostName} · {r.mode}
                              </span>
                              <StaffBadge badge={hostBadge} size="xs" />
                            </span>
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
                              Join
                            </span>
                          </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Trick Shot Preset Picker */}
          {variant === 'trick-shot' && (
            <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
                <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                  Trick Shot Challenges
                </h2>
              </div>
              <div className="space-y-1.5">
                {POOL_TRICK_SHOTS.map((preset) => {
                  const active = preset.id === trickPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => resetRack('trick-shot', 'vs-ai', preset.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-stone-900 dark:text-stone-100'
                          : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/50 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{preset.title}</span>
                        <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                          Par {preset.parShots}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-75 mt-0.5 line-clamp-2">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Potted Balls Display */}
          {variant !== 'trick-shot' && (
            <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <CircleDot className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                    {variant === '9-ball' ? '9-Ball Rack' : 'Potted Rack'}
                  </h2>
                </div>
                <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {pottedIds.length}/{variant === '9-ball' ? 9 : 15}
                </span>
              </div>

              {variant === '9-ball' ? (
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => {
                    const gone = pottedIds.includes(id);
                    const isNext = id === lowestNineTarget;
                    return (
                      <span
                        key={id}
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-all ${
                          gone ? 'opacity-100' : isNext ? 'opacity-100 ring-2 ring-amber-400' : 'opacity-30'
                        } ${id === 9 ? 'border-2 bg-white text-stone-900' : 'text-white'}`}
                        style={{
                          backgroundColor: id === 9 ? '#FFFFFF' : BALL_COLORS[id],
                          borderColor: id === 9 ? BALL_COLORS[9] : undefined,
                        }}
                      >
                        {id}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-1">
                      Solids (1–7)
                    </div>
                    <div className="flex flex-wrap gap-1.5 min-h-[26px]">
                      {[1, 2, 3, 4, 5, 6, 7].map((id) => {
                        const gone = pottedIds.includes(id);
                        return (
                          <span
                            key={id}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-opacity ${
                              gone ? 'opacity-100 text-white' : 'opacity-25 text-white'
                            }`}
                            style={{ backgroundColor: BALL_COLORS[id] }}
                          >
                            {id}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-1">
                      Stripes (9–15) & 8-Ball
                    </div>
                    <div className="flex flex-wrap gap-1.5 min-h-[26px]">
                      {[9, 10, 11, 12, 13, 14, 15, 8].map((id) => {
                        const gone = pottedIds.includes(id);
                        return (
                          <span
                            key={id}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold transition-opacity ${
                              gone ? 'opacity-100' : 'opacity-25'
                            } ${
                              id === 8
                                ? 'bg-stone-950 text-white border-stone-600'
                                : 'bg-white text-stone-900'
                            }`}
                            style={{ borderColor: id === 8 ? undefined : BALL_COLORS[id] }}
                          >
                            {id}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Cue & Table Cloth Locker */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                  Cue &amp; Felt Locker
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                {arcadeState.xp} XP
              </span>
            </div>

            {/* Toggle Tabs: Cues vs Table Cloth */}
            <div className="flex items-center rounded-lg bg-stone-100 dark:bg-stone-800 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setLockerTab('cues')}
                className={`flex-1 rounded-md py-1 px-2.5 transition-colors ${
                  lockerTab === 'cues'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                Cues ({POOL_CUE_STYLES.length})
              </button>
              <button
                type="button"
                onClick={() => setLockerTab('felt')}
                className={`flex-1 rounded-md py-1 px-2.5 transition-colors ${
                  lockerTab === 'felt'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                Table Cloth ({POOL_FELT_THEMES.length})
              </button>
            </div>

            {unlockNote && (
              <div className="rounded-lg border border-amber-300/70 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                {unlockNote}
              </div>
            )}

            <div className="space-y-1.5">
              {lockerTab === 'cues'
                ? POOL_CUE_STYLES.map((cue) => {
                    const active = cue.id === cueStyleId;
                    const unlocked = isItemUnlocked(arcadeState, 'pool-cue', cue.id);
                    return (
                      <button
                        key={cue.id}
                        type="button"
                        onClick={() => handleSelectCue(cue.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/50 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-2.5 w-8 rounded-full border border-black/15 shrink-0"
                            style={{
                              background: `linear-gradient(90deg, ${cue.buttColor} 48%, ${cue.inlayColor} 48%, ${cue.inlayColor} 58%, ${cue.shaftColor} 58%)`,
                            }}
                          />
                          <span className="truncate">{cue.name}</span>
                        </div>
                        {!unlocked && cue.unlockCostXp > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                            <Lock className="w-3 h-3" />
                            {cue.unlockCostXp} XP
                          </span>
                        )}
                      </button>
                    );
                  })
                : POOL_FELT_THEMES.map((felt) => {
                    const active = felt.id === feltThemeId;
                    const unlocked = isItemUnlocked(arcadeState, 'pool-felt', felt.id);
                    return (
                      <button
                        key={felt.id}
                        type="button"
                        onClick={() => handleSelectFelt(felt.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/50 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-3.5 w-5 rounded border shrink-0 shadow-xs"
                            style={{
                              background: `radial-gradient(circle at center, ${felt.centerHex} 0%, ${felt.edgeHex} 100%)`,
                              borderColor: felt.lipHex,
                            }}
                          />
                          <span className="truncate">{felt.name}</span>
                        </div>
                        {!unlocked && felt.unlockCostXp > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                            <Lock className="w-3 h-3" />
                            {felt.unlockCostXp} XP
                          </span>
                        )}
                      </button>
                    );
                  })}
            </div>
          </section>

          {/* Quick Rules Card */}
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2 text-xs text-stone-600 dark:text-stone-400">
            <div className="flex items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
              <Target className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>
                {variant === '9-ball'
                  ? '9-Ball Rules'
                  : variant === 'trick-shot'
                    ? 'Spin English Guide'
                    : '8-Ball Rules'}
              </span>
            </div>
            <p className="leading-relaxed">
              {variant === '9-ball'
                ? 'Strike the lowest-numbered ball first on every shot. Sink the 9-ball legally (direct or via combination) to win immediately.'
                : variant === 'trick-shot'
                  ? 'Drag the Cue Spin pad up for Topspin Follow, down for Backspin Draw, or left/right for side English curve and cushion kick.'
                  : 'Claim Solids or Stripes on the first legal pot, clear your group, then sink the 8-ball. Use Cue Spin to position for your next shot.'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
};
