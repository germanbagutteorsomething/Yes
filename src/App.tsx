import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Anchor,
  Archive,
  ArrowUpDown,
  BarChart3,
  Blocks,
  BookOpen,
  CarFront,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ClipboardCheck,
  Crosshair,
  Crown,
  Eraser,
  Flag,
  Gamepad2,
  Gauge,
  GitBranch,
  GraduationCap,
  Handshake,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Maximize2,
  Megaphone,
  MessageSquare,
  Minimize2,
  Monitor,
  Moon,
  Mountain,
  Move,
  Palette,
  PenTool,
  Puzzle,
  RefreshCw,
  Rocket,
  RotateCcw,
  Settings,
  Shield,
  Sliders,
  Spade,
  Sparkles,
  Sun,
  Swords,
  Target,
  TrainFront,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { ChessStartScreen, type SetupOpponentChoice } from './components/ChessStartScreen';
import type { AdminControlledGameId } from './types/admin';
import { parsePrankEffectFromAlert, type ActivePrankPayload } from './types/prankFx';
import { CrazyhousePocketBar } from './components/CrazyhousePocketBar';
import { EvalBar, formatEvalLabel } from './components/EvalBar';
import { GamesHub } from './components/GamesHub';
import { LiveCoachPanel } from './components/LiveCoachPanel';
import { LichessChatPanel } from './components/LichessChatPanel';
import { LichessPanel } from './components/LichessPanel';
import { GameLoadingScreen, ModalLoadingScreen } from './components/LoadingScreen';
import { MatchAnalysisPanel } from './components/MatchAnalysisPanel';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { JumpscareOverlay } from './components/JumpscareOverlay';
import { OnlineChessChatPanel } from './components/OnlineChessChatPanel';
import { OnlineChessPanel } from './components/OnlineChessPanel';
import { OpeningCoachPanel } from './components/OpeningCoachPanel';
import { PlayerBar } from './components/PlayerBar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { chunkLoaders, prefetchGameChunk } from './utils/lazyChunks';

const AdminPanelModal = lazy(() =>
  chunkLoaders.admin().then((m) => ({ default: m.AdminPanelModal }))
);
const ArchiveWorkspace = lazy(() =>
  chunkLoaders.archive().then((m) => ({ default: m.ArchiveWorkspace }))
);
const BrawlGameWorkspace = lazy(() =>
  chunkLoaders.brawl().then((m) => ({ default: m.BrawlGameWorkspace }))
);
const DriftGameWorkspace = lazy(() =>
  chunkLoaders.drift().then((m) => ({ default: m.DriftGameWorkspace }))
);
const EndgamesWorkspace = lazy(() =>
  chunkLoaders.endgames().then((m) => ({ default: m.EndgamesWorkspace }))
);
const HeistGameWorkspace = lazy(() =>
  chunkLoaders.heist().then((m) => ({ default: m.HeistGameWorkspace }))
);
const LearnWorkspace = lazy(() =>
  chunkLoaders.learn().then((m) => ({ default: m.LearnWorkspace }))
);
const PlayerPmModal = lazy(() =>
  chunkLoaders.pm().then((m) => ({ default: m.PlayerPmModal }))
);
const PlayerReportModal = lazy(() =>
  chunkLoaders.report().then((m) => ({ default: m.PlayerReportModal }))
);
const PoolGameWorkspace = lazy(() =>
  chunkLoaders.pool().then((m) => ({ default: m.PoolGameWorkspace }))
);
const PuzzlesWorkspace = lazy(() =>
  chunkLoaders.puzzles().then((m) => ({ default: m.PuzzlesWorkspace }))
);
const RefereeGameWorkspace = lazy(() =>
  chunkLoaders.referee().then((m) => ({ default: m.RefereeGameWorkspace }))
);
const HookshotGameWorkspace = lazy(() =>
  chunkLoaders.hookshot().then((m) => ({ default: m.HookshotGameWorkspace }))
);
const AutobahnGameWorkspace = lazy(() =>
  chunkLoaders.autobahn().then((m) => ({ default: m.AutobahnGameWorkspace }))
);
const BatCaveGameWorkspace = lazy(() =>
  chunkLoaders.batcave().then((m) => ({ default: m.BatCaveGameWorkspace }))
);
const BlockBlastGameWorkspace = lazy(() =>
  chunkLoaders.blockblast().then((m) => ({ default: m.BlockBlastGameWorkspace }))
);
const BrickBlitzGameWorkspace = lazy(() =>
  chunkLoaders.brickblitz().then((m) => ({ default: m.BrickBlitzGameWorkspace }))
);
const DinoRunnerGameWorkspace = lazy(() =>
  chunkLoaders.dinorunner().then((m) => ({ default: m.DinoRunnerGameWorkspace }))
);
const PixelpfadGameWorkspace = lazy(() =>
  chunkLoaders.pixelpfad().then((m) => ({ default: m.PixelpfadGameWorkspace }))
);
const MetroDashGameWorkspace = lazy(() =>
  chunkLoaders.metrodash().then((m) => ({ default: m.MetroDashGameWorkspace }))
);
const CrownClashGameWorkspace = lazy(() =>
  chunkLoaders.crownclash().then((m) => ({ default: m.CrownClashGameWorkspace }))
);
const CasinoGameWorkspace = lazy(() =>
  chunkLoaders.casino().then((m) => ({ default: m.CasinoGameWorkspace }))
);
const SketchGameWorkspace = lazy(() =>
  chunkLoaders.sketch().then((m) => ({ default: m.SketchGameWorkspace }))
);
const SkiGameWorkspace = lazy(() =>
  chunkLoaders.ski().then((m) => ({ default: m.SkiGameWorkspace }))
);
const StrikerGameWorkspace = lazy(() =>
  chunkLoaders.striker().then((m) => ({ default: m.StrikerGameWorkspace }))
);
const LeaderboardWorkspace = lazy(() =>
  chunkLoaders.leaderboards().then((m) => ({ default: m.LeaderboardWorkspace }))
);
import {
  applyManualStatsToLocalStorage,
  clearLeaderboardCache,
  removeLeaderboardEntryFromCache,
  syncMyLeaderboardEntry,
} from './engine/leaderboardService';
import type { ArcadeGameId } from './types/arcade';
import { OPENING_COACH_LINES, type OpeningCoachLine } from './data/openingCoach';
import { detectOpening } from './data/openings';
import { useFullscreen } from './hooks/useFullscreen';
import { useStaffBadges } from './hooks/useStaffBadges';
import { auth, signInGuestAnonymously, signInWithGoogle, signOutFirebase } from './firebase';
import {
  canUserAccessJumpscares,
  checkIsUserAdmin,
  clearOnlinePresence,
  EMPTY_ADMIN_PERMISSIONS,
  ensureAdminChessElo400GlobalReset,
  generateLiveSessionId,
  isBanActive,
  publishOnlinePresence,
  publishSingleplayerMatch,
  subscribeToGlobalArcadeConfig,
  subscribeToMyAdminPms,
  subscribeToMyBanStatus,
  subscribeToMyPlayerAlerts,
  subscribeToMyPresenceReset,
  subscribeToMyStatOverride,
  subscribeToMyXpReset,
  syncLiveSingleplayerMatch,
  syncMyStaffBadge,
  type AdminUserStatus,
} from './engine/adminService';
import { getBotMove } from './engine/botService';
import {
  cancelOnlineChallenge,
  createOnlineChallenge,
  decodeMoveRecordToken,
  fetchOnlineGameFromServer,
  finishOnlineGame,
  getDeterministicRematchId,
  hasSavedDeviceNickname,
  isDefaultNickname,
  joinOnlineChallenge,
  loadLocalSavedNickname,
  loadUserNickname,
  requestOrJoinRematch,
  saveUserNickname,
  sendOnlineDrawOffer,
  setActiveBlockedWords,
  submitOnlineMove,
  subscribeToMyOnlineGames,
  subscribeToOpenLobby,
  subscribeToOnlineGame,
  sanitizeRoomCode,
  subscribeToOnlineChessChat,
  type OnlineChessChatMessage,
  type OnlineChessGame,
  type OnlineVisibility,
  type SnapshotMeta,
} from './engine/onlineChessService';
import {
  checkMoveIsBrilliant,
  isRookSacrifice,
  isTacticalSacrifice,
  stockfishService,
} from './engine/stockfishService';

import {
  abortLichessGame,
  acceptLichessChallenge,
  cancelLichessChallenge,
  canUseLichessPkceRedirect,
  challengeLichessAi,
  challengeLichessUser,
  claimLichessVictory,
  createLichessSeek,
  declineLichessChallenge,
  fetchLichessAccount,
  fetchOngoingLichessGames,
  handleLichessDraw,
  handleLichessOAuthCallbackOnBoot,
  loadStoredLichessAuth,
  resignLichessGame,
  revokeLichessToken,
  saveStoredLichessAuth,
  sendLichessChat,
  sendLichessMove,
  startLichessPkceLogin,
  subscribeLichessEvents,
  subscribeLichessGame,
  subscribeNativeLichessOAuthCallback,
  verifyAndSaveLichessToken,
  type StoredLichessAuth,
} from './engine/lichessService';
import { isNativeApp } from './utils/appUrl';
import type {
  LichessChallenge,
  LichessChatMessage,
  LichessGameState,
  LichessNowPlayingGame,
} from './types/lichess';
import { getVariantEngineMove, getVariantHintMove } from './engine/variantAi';
import {
  BOT_PROFILES,
  COACH_PROFILES,
  GAME_VARIANTS,
  STOCKFISH_LEVELS,
  TIME_CONTROLS,
  type AppView,
  type BoardAnnotationColor,
  type BoardArrow,
  type BoardHighlight,
  type BoardTheme,
  type BotId,
  type BrilliantEditEffect,
  type ChessAnimationSpeed,
  type CoachId,
  type CrazyhouseSetupMode,
  type DroppablePiece,
  type GameMode,
  type GameResult,
  type GameVariant,
  type LiveCoachComment,
  type MatchAnalysisResult,
  type MontageStyleTheme,
  type MoveRecord,
  type OpponentKind,
  type PendingPromotion,
  type PieceSet,
  type PlayerColor,
  type PositionEval,
  type Premove,
  type PromotionPiece,
  type SavedMatch,
  type SideChoice,
  type StockfishLevelConfig,
  type StockfishLevelNumber,
  type StoredChessElo,
  type TimeControlId,
  type VictoryCelebrationFx,
} from './types/chess';
import {
  DEFAULT_ARCADE_CONFIG,
  type AdminChatThreadRecord,
  type ArcadeGlobalConfig,
  type BannedUserRecord,
  type PlayerAlertRecord,
} from './types/admin';
import { ARCADE_UNLOCKABLES } from './types/arcade';
import type { SkiMapId } from './types/ski';
import {
  ARCADE_XP_CHANGED_EVENT,
  ARCADE_XP_TOAST_EVENT,
  getAppliedGlobalXpEpoch,
  getAppliedUserStatOverrideNonce,
  getAppliedUserXpNonce,
  isItemUnlocked,
  loadArcadeState,
  recordDailyProgress,
  resetArcadeXp,
  setActiveXpMultiplier,
  setAppliedGlobalXpEpoch,
  setAppliedUserStatOverrideNonce,
  setAppliedUserXpNonce,
  unlockArcadeItem,
} from './utils/arcadeProgress';
import {
  executeBombMoveOnChess,
  getBombLegalMoves,
  replayBombChess,
  safeIsCheck,
} from './utils/bombChess';
import {
  computeCrazyhouseState,
  executeCrazyhouseDropOnChess,
  getCrazyhouseLegalDropSquares,
  parseCrazyhouseDropNotation,
  replayCrazyhouseChess,
} from './utils/crazyhouse';
import { recordChessBugAbuseAttempt } from './utils/chessAbuseMonitor';
import { DEFAULT_CHESS_ELO, getChessRankTitle } from './utils/elo';
import {
  buildCoachPositionPlanTip,
  buildCoachReplyComment,
  buildHumanMoveCoachComment,
} from './utils/liveCoachEngine';
import { playChessSound, stopBrilliantEditMusic } from './utils/sound';
import { useAndroidBackButton } from './hooks/useAndroidBackButton';
import {
  ACCENT_COLOR_PRESETS,
  clearSavedMatches,
  deleteSavedMatch,
  getSystemPrefersDark,
  hasElo400CloudSyncedForUid,
  loadChessElo,
  loadDefeatedBots,
  loadDefeatedLevels,
  loadPreferences,
  loadSavedMatches,
  type ThemeMode,
  markBotDefeated,
  markElo400CloudSyncedForUid,
  markLevelDefeated,
  recordChessEloResult,
  saveMatchToHistory,
  savePreferences,
  updateMatchAnalysisInHistory,
  type AccentColor,
} from './utils/storage';
import {
  computeFogVisibleSquares,
  evaluateVariantGameEnd,
  findKingSquare,
  generateVariantStartFen,
  getThreeCheckCounts,
  getVariantLegalMoves,
  isVariantMoveLegal,
} from './utils/variants';

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MAX_ENGINE_HINTS = 3;

type SidebarTab = 'moves' | 'chat' | 'coach' | 'analysis';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAPTURE_ORDER: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];

function countPiecesOnBoard(fen: string): Record<PlayerColor, Record<PieceSymbol, number>> {
  const temp = new Chess();
  try {
    temp.load(fen, { skipValidation: true });
  } catch {
    // fallback to default board if FEN invalid
  }

  const counts: Record<PlayerColor, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };

  for (const row of temp.board()) {
    for (const cell of row) {
      if (cell) {
        counts[cell.color][cell.type] += 1;
      }
    }
  }
  return counts;
}

function computeMaterialAndCaptures(fen: string, startFen: string) {
  const startCounts = countPiecesOnBoard(startFen);
  const currentCounts = countPiecesOnBoard(fen);

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const pieceType of CAPTURE_ORDER) {
    const missingBlack = Math.max(0, startCounts.b[pieceType] - currentCounts.b[pieceType]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(pieceType);

    const missingWhite = Math.max(0, startCounts.w[pieceType] - currentCounts.w[pieceType]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(pieceType);
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  for (const pieceType of ['p', 'n', 'b', 'r', 'q'] as PieceSymbol[]) {
    whiteMaterial += currentCounts.w[pieceType] * PIECE_VALUES[pieceType];
    blackMaterial += currentCounts.b[pieceType] * PIECE_VALUES[pieceType];
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteLead: Math.max(0, whiteMaterial - blackMaterial),
    blackLead: Math.max(0, blackMaterial - whiteMaterial),
  };
}

function findCheckedKingSquare(fen: string): Square | null {
  const temp = new Chess();
  try {
    temp.load(fen, { skipValidation: true });
  } catch {
    return null;
  }
  if (!safeIsCheck(temp)) return null;
  const turn = temp.turn();
  for (const row of temp.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === turn) {
        return cell.square;
      }
    }
  }
  return null;
}

function evaluateGameEnd(
  chess: Chess,
  variant: GameVariant = 'standard',
  moves: MoveRecord[] = [],
  startFen: string = INITIAL_FEN,
  crazyhouseSetup: CrazyhouseSetupMode = 'classic'
): GameResult | null {
  return evaluateVariantGameEnd(chess, variant, moves, undefined, startFen, crazyhouseSetup);
}

function hasSufficientMaterialForTimeout(
  chess: Chess,
  color: PlayerColor,
  variant: GameVariant = 'standard'
): boolean {
  if (
    variant === 'king-of-the-hill' ||
    variant === 'racing-kings' ||
    variant === 'crazyhouse'
  ) {
    return true;
  }
  let knights = 0;
  let bishops = 0;
  let pawnsOrHeavy = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color) continue;
      if (cell.type === 'p' || cell.type === 'r' || cell.type === 'q') {
        if (variant !== 'bomb') return true;
        pawnsOrHeavy += 1;
      }
      if (cell.type === 'n') knights += 1;
      if (cell.type === 'b') bishops += 1;
    }
  }
  if (variant === 'bomb') {
    return pawnsOrHeavy + knights + bishops > 0;
  }
  return bishops >= 2 || (bishops >= 1 && knights >= 1) || knights >= 3;
}

function resolveSideChoice(choice: SideChoice): PlayerColor {
  if (choice === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b';
  }
  return choice;
}

function createMatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 32);
  }
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`.slice(0, 32);
}

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const chessRef = useRef<Chess>(new Chess());
  const engineAbortRef = useRef<AbortController | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const hintAbortRef = useRef<AbortController | null>(null);
  const coachPlanAbortRef = useRef<AbortController | null>(null);
  const currentMatchIdRef = useRef<string | null>(null);
  const isLoadedArchiveRef = useRef<boolean>(false);

  // Top-Level Game Hub & Studio Layout
  const [activeGame, setActiveGame] = useState<'hub' | 'leaderboards' | 'chess' | 'ski' | 'pool' | 'heist' | 'drift' | 'brawl' | 'striker' | 'referee' | 'sketch' | 'hookshot' | 'autobahn' | 'batcave' | 'blockblast' | 'brickblitz' | 'dinorunner' | 'pixelpfad' | 'metrodash' | 'crownclash' | 'casino'>('hub');
  const [allGamesMenuOpen, setAllGamesMenuOpen] = useState(false);
  const allGamesMenuRef = useRef<HTMLDivElement | null>(null);
  const [activeView, setActiveView] = useState<AppView>('play');
  const [chessPlayPhase, setChessPlayPhase] = useState<'setup' | 'playing'>('setup');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('moves');
  const [requestedSkiMapId, setRequestedSkiMapId] = useState<SkiMapId | null>(null);
  const [requestedSkiNonce, setRequestedSkiNonce] = useState<number>(0);
  const [requestedPoolRoomCode, setRequestedPoolRoomCode] = useState<string | null>(null);
  const [requestedDriftRoomCode, setRequestedDriftRoomCode] = useState<string | null>(null);
  const [requestedSketchRoomCode, setRequestedSketchRoomCode] = useState<string | null>(null);
  const [arcadeState, setArcadeState] = useState(() => loadArcadeState());
  const [boardUnlockNotice, setBoardUnlockNotice] = useState<string | null>(null);

  // Preferences (persisted)
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode ?? 'system');
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const [accentColor, setAccentColor] = useState<AccentColor>(
    initialPrefs.accentColor ?? 'emerald'
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(initialPrefs.boardTheme);
  const [pieceSet, setPieceSet] = useState<PieceSet>(initialPrefs.pieceSet);
  const [animationSpeed, setAnimationSpeed] = useState<ChessAnimationSpeed>(
    initialPrefs.animationSpeed ?? 'smooth'
  );
  const [skiLegacyPhysics, setSkiLegacyPhysics] = useState<boolean>(
    Boolean(initialPrefs.skiLegacyPhysics)
  );
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settingsNicknameDraft, setSettingsNicknameDraft] = useState<string>('');
  const [settingsNicknameSaving, setSettingsNicknameSaving] = useState<boolean>(false);
  const [settingsNicknameSaved, setSettingsNicknameSaved] = useState<boolean>(false);
  const [settingsNicknameError, setSettingsNicknameError] = useState<string | null>(null);
  const [xpToast, setXpToast] = useState<{ id: number; amount: number; reason?: string } | null>(
    null
  );

  // Cross-Site Firestore Admin Panel & Live Global Config
  const [globalArcadeConfig, setGlobalArcadeConfig] = useState<ArcadeGlobalConfig>(
    DEFAULT_ARCADE_CONFIG
  );
  const [adminStatus, setAdminStatus] = useState<AdminUserStatus>({
    isAdmin: false,
    isOwner: false,
    role: null,
    roleName: '',
    permissions: { ...EMPTY_ADMIN_PERMISSIONS },
  });
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(false);
  const [activePrank, setActivePrank] = useState<ActivePrankPayload | null>(null);
  const consumedPrankIdsRef = useRef<Set<string>>(
    (() => {
      if (typeof window === 'undefined') return new Set<string>();
      try {
        const raw = window.localStorage.getItem('sq8_consumed_prank_fx_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed)
          ? new Set<string>(parsed.map((x) => String(x)))
          : new Set<string>();
      } catch {
        return new Set<string>();
      }
    })()
  );
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [bannerDismissedKey, setBannerDismissedKey] = useState<string | null>(null);
  const [updateRemainingSeconds, setUpdateRemainingSeconds] = useState<number | null>(null);
  const updateFallbackStartRef = useRef<{ key: string; startMs: number } | null>(null);
  const [myBanRecord, setMyBanRecord] = useState<BannedUserRecord | null>(null);
  const myBanRecordRef = useRef<BannedUserRecord | null>(null);
  const [playerAlerts, setPlayerAlerts] = useState<PlayerAlertRecord[]>([]);
  const [myAdminPms, setMyAdminPms] = useState<AdminChatThreadRecord[]>([]);
  const [pmModalOpen, setPmModalOpen] = useState<boolean>(false);
  const [selectedPmChatId, setSelectedPmChatId] = useState<string | null>(null);
  const [dismissedPmBannerAtMs, setDismissedPmBannerAtMs] = useState<number>(0);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('sq8_dismissed_alerts_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  });

  // Game configuration
  const [gameMode, setGameMode] = useState<GameMode>('stockfish');
  const [opponentKind, setOpponentKind] = useState<OpponentKind>('stockfish');
  const [stockfishLevel, setStockfishLevel] = useState<StockfishLevelNumber>(4);
  const [selectedBotId, setSelectedBotId] = useState<BotId>('tara');
  const [selectedCoachId, setSelectedCoachId] = useState<CoachId>('leo');
  const [coachWarnOnBlunder, setCoachWarnOnBlunder] = useState<boolean>(true);
  const [coachFeed, setCoachFeed] = useState<LiveCoachComment[]>([]);
  const [isCoachEvaluating, setIsCoachEvaluating] = useState<boolean>(false);
  const [isCoachFetchingPlan, setIsCoachFetchingPlan] = useState<boolean>(false);
  const [coachPlanArrow, setCoachPlanArrow] = useState<{ from: string; to: string } | null>(null);
  const [coachPausedForBlunderPly, setCoachPausedForBlunderPly] = useState<number | null>(null);
  const [blunderBypassPly, setBlunderBypassPly] = useState<number | null>(null);
  const lastReviewedCoachPlyRef = useRef<number>(-1);
  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const {
    containerRef: chessFullscreenRef,
    isFullscreen: isChessFullscreen,
    toggleFullscreen: toggleChessFullscreen,
  } = useFullscreen<HTMLDivElement>();
  const [humanColor, setHumanColor] = useState<PlayerColor>('w');
  const [variant, setVariant] = useState<GameVariant>('standard');
  const [crazyhouseSetup, setCrazyhouseSetup] = useState<CrazyhouseSetupMode>('classic');
  const [selectedDropPiece, setSelectedDropPiece] = useState<DroppablePiece | null>(null);
  const [startFen, setStartFen] = useState<string>(INITIAL_FEN);
  const [variantNote, setVariantNote] = useState<string | null>(null);
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('blitz-5');
  const [autoFlipTwoPlayer, setAutoFlipTwoPlayer] = useState<boolean>(false);
  const [flipped, setFlipped] = useState<boolean>(false);

  // Live board & move state
  const [fen, setFen] = useState<string>(INITIAL_FEN);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [turn, setTurn] = useState<PlayerColor>('w');
  const [isCheck, setIsCheck] = useState<boolean>(false);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const [isEngineThinking, setIsEngineThinking] = useState<boolean>(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [retryEngineTurnNonce, setRetryEngineTurnNonce] = useState<number>(0);

  // Premoves, hints, annotations
  const [premove, setPremove] = useState<Premove | null>(null);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [highlights, setHighlights] = useState<BoardHighlight[]>([]);
  const [hintArrow, setHintArrow] = useState<{ from: string; to: string } | null>(null);
  const [hintDrop, setHintDrop] = useState<{ piece: DroppablePiece; to: Square } | null>(null);
  const [isFetchingHint, setIsFetchingHint] = useState<boolean>(false);
  const [hintsUsed, setHintsUsed] = useState<number>(0);

  // Clocks
  const [clocksMs, setClocksMs] = useState<{ w: number; b: number }>({
    w: 300_000,
    b: 300_000,
  });
  const clocksMsRef = useRef(clocksMs);
  clocksMsRef.current = clocksMs;
  const singleplayerSessionIdRef = useRef<string | null>(null);

  // Match Analysis & Live Advantage Bar
  const [analysisResult, setAnalysisResult] = useState<MatchAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<{
    completed: number;
    total: number;
  }>({ completed: 0, total: 0 });
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [showEvalBar, setShowEvalBar] = useState<boolean>(true);
  const [liveEval, setLiveEval] = useState<PositionEval | null>(null);
  const liveEvalCacheRef = useRef<Map<string, PositionEval>>(new Map());
  const [pendingRookSacCheck, setPendingRookSacCheck] = useState<{
    fenBefore: string;
    fenAfter: string;
    lan: string;
    san: string;
    color: PlayerColor;
  } | null>(null);
  const [brilliantEdit, setBrilliantEdit] = useState<BrilliantEditEffect | null>(null);
  const brilliantEditTimerRef = useRef<number | null>(null);

  const dismissBrilliantEdit = useCallback(() => {
    if (brilliantEditTimerRef.current !== null) {
      window.clearTimeout(brilliantEditTimerRef.current);
      brilliantEditTimerRef.current = null;
    }
    setBrilliantEdit(null);
    stopBrilliantEditMusic();
  }, []);

  const triggerBrilliantEdit = useCallback(
    (payload: {
      square: Square;
      from?: Square;
      san: string;
      isRookSac: boolean;
      pieceType?: PieceSymbol;
      pieceColor?: PlayerColor;
      fenBefore?: string;
      fenAfter?: string;
    }) => {
      if (brilliantEditTimerRef.current !== null) {
        window.clearTimeout(brilliantEditTimerRef.current);
      }
      setBrilliantEdit({
        key: Date.now() + Math.random(),
        square: payload.square,
        from: payload.from,
        san: payload.san,
        isRookSacrifice: payload.isRookSac,
        pieceType: payload.pieceType,
        pieceColor: payload.pieceColor,
        fenBefore: payload.fenBefore,
        fenAfter: payload.fenAfter,
        montageStyle: (arcadeState.equippedMontageStyle as MontageStyleTheme) ?? 'classic',
      });
      brilliantEditTimerRef.current = window.setTimeout(() => {
        setBrilliantEdit(null);
        brilliantEditTimerRef.current = null;
      }, 7750);
    },
    [arcadeState.equippedMontageStyle]
  );

  useEffect(() => {
    if (!allGamesMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (allGamesMenuRef.current && !allGamesMenuRef.current.contains(e.target as Node)) {
        setAllGamesMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAllGamesMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [allGamesMenuOpen]);

  useEffect(() => {
    return () => {
      if (brilliantEditTimerRef.current !== null) {
        window.clearTimeout(brilliantEditTimerRef.current);
      }
      stopBrilliantEditMusic();
    };
  }, []);

  // Mobile Board Tools & Interactive Planning Mode
  const [boardToolMode, setBoardToolMode] = useState<'move' | 'arrow'>('move');
  const [annotationColor, setAnnotationColor] = useState<BoardAnnotationColor>('emerald');
  const [isPlanningMode, setIsPlanningMode] = useState<boolean>(false);
  const [planningAnchorFen, setPlanningAnchorFen] = useState<string>(INITIAL_FEN);
  const [planningAnchorLabel, setPlanningAnchorLabel] = useState<string>('Live Position');
  const [planningMoves, setPlanningMoves] = useState<MoveRecord[]>([]);
  const [planningIndex, setPlanningIndex] = useState<number>(-1);

  // Opening Coach Explorer
  const [activeCoachLineId, setActiveCoachLineId] = useState<string | null>(null);
  const [coachAutoReply, setCoachAutoReply] = useState<boolean>(true);
  const [coachShowArrow, setCoachShowArrow] = useState<boolean>(true);
  const [coachDeviatedAtPly, setCoachDeviatedAtPly] = useState<number | null>(null);

  // Online Multiplayer State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const staffBadges = useStaffBadges(firebaseUser, adminStatus);
  const [onlineNickname, setOnlineNickname] = useState<string>(
    () => loadLocalSavedNickname() ?? 'Player'
  );
  const [hasSavedNickname, setHasSavedNickname] = useState<boolean>(() =>
    hasSavedDeviceNickname()
  );
  const onlineNicknameRef = useRef<string>(onlineNickname);
  onlineNicknameRef.current = onlineNickname;
  const [activeOnlineGame, setActiveOnlineGame] = useState<OnlineChessGame | null>(null);
  const [pendingInviteGame, setPendingInviteGame] = useState<OnlineChessGame | null>(null);
  const [openLobbyGames, setOpenLobbyGames] = useState<OnlineChessGame[]>([]);
  const [myOnlineGames, setMyOnlineGames] = useState<OnlineChessGame[]>([]);
  const [rematchRoom, setRematchRoom] = useState<OnlineChessGame | null>(null);
  const [onlineBusy, setOnlineBusy] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineSyncStatus, setOnlineSyncStatus] = useState<
    'synced' | 'syncing' | 'reconnecting' | 'error'
  >('synced');
  const [onlineReconnectNonce, setOnlineReconnectNonce] = useState<number>(0);
  const [isOnlineMoveSubmitting, setIsOnlineMoveSubmitting] = useState<boolean>(false);
  const isOnlineMoveSubmittingRef = useRef<boolean>(false);
  const activeOnlineGameRef = useRef<OnlineChessGame | null>(activeOnlineGame);
  activeOnlineGameRef.current = activeOnlineGame;
  const [requestedChessRoomCode, setRequestedChessRoomCode] = useState<string | null>(null);
  const [onlineChatMessages, setOnlineChatMessages] = useState<OnlineChessChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const lastSeenChatCountRef = useRef<number>(0);
  const lastFlippedRoomIdRef = useRef<string | null>(null);
  const lastAppliedOnlineBoardRef = useRef<{
    id: string;
    ply: number;
    fen: string;
    status: string;
  }>({ id: '', ply: -1, fen: '', status: '' });
  const timeoutSubmittedForRoomRef = useRef<string | null>(null);

  // Lichess Board API Live Play State
  const [lichessAuth, setLichessAuth] = useState<StoredLichessAuth | null>(() =>
    loadStoredLichessAuth()
  );
  const [lichessAuthBusy, setLichessAuthBusy] = useState<boolean>(false);
  const [lichessError, setLichessError] = useState<string | null>(null);
  const canLichessPkce = useMemo(() => canUseLichessPkceRedirect(), []);
  const [lichessOngoingGames, setLichessOngoingGames] = useState<LichessNowPlayingGame[]>([]);
  const [lichessChallenges, setLichessChallenges] = useState<LichessChallenge[]>([]);
  const [activeLichessGameId, setActiveLichessGameId] = useState<string | null>(null);
  const [activeLichessGame, setActiveLichessGame] = useState<LichessGameState | null>(null);
  const activeLichessGameRef = useRef<LichessGameState | null>(activeLichessGame);
  activeLichessGameRef.current = activeLichessGame;
  const [lichessChatMessages, setLichessChatMessages] = useState<LichessChatMessage[]>([]);
  const [isLichessSeeking, setIsLichessSeeking] = useState<boolean>(false);
  const [lichessSeekWaitSec, setLichessSeekWaitSec] = useState<number>(0);
  const [lichessBusy, setLichessBusy] = useState<boolean>(false);
  const [isLichessMoveSubmitting, setIsLichessMoveSubmitting] = useState<boolean>(false);
  const isLichessMoveSubmittingRef = useRef<boolean>(false);
  const lichessSeekAbortRef = useRef<AbortController | null>(null);
  const lichessExpectingAutoOpenRef = useRef<boolean>(false);
  const lichessEventStreamStartRef = useRef<number>(0);
  const lastFlippedLichessGameRef = useRef<string | null>(null);
  const lastAppliedLichessRef = useRef<{ id: string; moves: string; status: string }>({
    id: '',
    moves: '',
    status: '',
  });
  const lastSeenLichessChatCountRef = useRef<number>(0);

  const lichessMyColor = useMemo<PlayerColor | null>(() => {
    if (!activeLichessGame || !lichessAuth) return null;
    const myId = lichessAuth.account.id.toLowerCase();
    const myName = lichessAuth.account.username.toLowerCase();
    if (
      activeLichessGame.white.id.toLowerCase() === myId ||
      activeLichessGame.white.name.toLowerCase() === myName
    ) {
      return 'w';
    }
    if (
      activeLichessGame.black.id.toLowerCase() === myId ||
      activeLichessGame.black.name.toLowerCase() === myName
    ) {
      return 'b';
    }
    return null;
  }, [activeLichessGame, lichessAuth]);

  useEffect(() => {
    let mounted = true;
    let lastUid: string | null = null;
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      const nextUid = u?.uid ?? null;
      if (lastUid && nextUid !== lastUid) {
        singleplayerSessionIdRef.current = null;
      }
      lastUid = nextUid;

      if (u) {
        setFirebaseUser(u);
        setAuthReady(true);
        const nick = await loadUserNickname(u);
        if (mounted) {
          setOnlineNickname(nick);
          setHasSavedNickname(hasSavedDeviceNickname());
          const needElo400Sync = !hasElo400CloudSyncedForUid(u.uid);
          void syncMyLeaderboardEntry({
            user: u,
            nickname: nick,
            force: needElo400Sync,
            allowDecrease: needElo400Sync,
          }).then((res) => {
            if (needElo400Sync && res.syncedToCloud) {
              markElo400CloudSyncedForUid(u.uid);
            }
          });
        }
      } else {
        singleplayerSessionIdRef.current = null;
        try {
          const guest = await signInGuestAnonymously();
          if (mounted) {
            lastUid = guest.uid;
            setFirebaseUser(guest);
            setAuthReady(true);
            const nick = await loadUserNickname(guest);
            if (mounted) {
              setOnlineNickname(nick);
              setHasSavedNickname(hasSavedDeviceNickname());
              const needElo400Sync = !hasElo400CloudSyncedForUid(guest.uid);
              void syncMyLeaderboardEntry({
                user: guest,
                nickname: nick,
                force: needElo400Sync,
                allowDecrease: needElo400Sync,
              }).then((res) => {
                if (needElo400Sync && res.syncedToCloud) {
                  markElo400CloudSyncedForUid(guest.uid);
                }
              });
            }
          }
        } catch {
          if (mounted) {
            setFirebaseUser(null);
            setAuthReady(true);
          }
        }
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1') {
      setAdminModalOpen(true);
    }
    const roomParam = params.get('room');
    const poolRoomParam = params.get('poolRoom');
    const driftRoomParam = params.get('driftRoom');
    const sketchRoomParam = params.get('sketchRoom');
    if (sketchRoomParam) {
      const cleanSketch = sanitizeRoomCode(sketchRoomParam);
      if (cleanSketch.length >= 4) {
        setRequestedSketchRoomCode(cleanSketch);
        setActiveGame('sketch');
      }
    }
    if (driftRoomParam) {
      const cleanDrift = sanitizeRoomCode(driftRoomParam);
      if (cleanDrift.length >= 4) {
        setRequestedDriftRoomCode(cleanDrift);
        setActiveGame('drift');
      }
    }
    if (poolRoomParam) {
      const cleanPool = sanitizeRoomCode(poolRoomParam);
      if (cleanPool.length >= 4) {
        setRequestedPoolRoomCode(cleanPool);
        setActiveGame('pool');
      }
    }
    if (roomParam) {
      const clean = sanitizeRoomCode(roomParam);
      if (clean.length >= 4) {
        setRequestedChessRoomCode(clean);
        setGameMode('online');
        setActiveGame('chess');
        setActiveView('play');
        setChessPlayPhase('playing');
      }
    }
  }, []);

  useEffect(() => {
    if (!requestedChessRoomCode || !authReady) return;
    const roomCode = requestedChessRoomCode;
    if (!firebaseUser) {
      setOnlineError('Please sign in or tap Play as Guest to open challenge room ' + roomCode + '.');
      setRequestedChessRoomCode(null);
      return;
    }
    let cancelled = false;
    setOnlineBusy(true);
    setOnlineError(null);
    void fetchOnlineGameFromServer(roomCode)
      .then((g) => {
        if (cancelled) return;
        setRequestedChessRoomCode(null);
        if (g) {
          if (g.hostUid === firebaseUser.uid || g.guestUid === firebaseUser.uid) {
            lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
            setActiveOnlineGame(g);
            setPendingInviteGame(null);
          } else {
            setPendingInviteGame(g);
          }
          setGameMode('online');
          setActiveGame('chess');
          setActiveView('play');
          setChessPlayPhase('playing');
          setSidebarTab('moves');
        } else {
          setOnlineError(`Challenge room ${roomCode} was not found or has already expired.`);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setRequestedChessRoomCode(null);
        setOnlineError(err instanceof Error ? err.message : `Unable to load challenge room ${roomCode}.`);
      })
      .finally(() => {
        if (!cancelled) setOnlineBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, requestedChessRoomCode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setAdminModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void checkIsUserAdmin(firebaseUser).then((res) => {
      if (cancelled) return;
      setAdminStatus(res);
      if (res.isAdmin && firebaseUser) {
        void syncMyStaffBadge(firebaseUser, res);
        void ensureAdminChessElo400GlobalReset(firebaseUser, res.permissions).then((resetRes) => {
          if (!cancelled && resetRes && resetRes.updatedCount > 0) {
            setChessElo(loadChessElo());
          }
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = subscribeToGlobalArcadeConfig(
      (cfg) => {
        setGlobalArcadeConfig(cfg);
      },
      () => {
        // Keep last valid / default config if offline
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  useEffect(() => {
    setActiveXpMultiplier(globalArcadeConfig.xpMultiplier);
  }, [globalArcadeConfig.xpMultiplier]);

  useEffect(() => {
    setActiveBlockedWords(globalArcadeConfig.blockedWords);
  }, [globalArcadeConfig.blockedWords]);

  useEffect(() => {
    if (!firebaseUser) {
      myBanRecordRef.current = null;
      setMyBanRecord(null);
      setPlayerAlerts([]);
      setMyAdminPms([]);
      return;
    }
    const unsubBan = subscribeToMyBanStatus(firebaseUser.uid, (ban) => {
      myBanRecordRef.current = ban;
      setMyBanRecord(ban);
    });
    const unsubAlerts = subscribeToMyPlayerAlerts(firebaseUser.uid, (alerts) => {
      setPlayerAlerts(alerts);
    });
    const unsubPms = subscribeToMyAdminPms(
      firebaseUser.uid,
      (threads) => {
        setMyAdminPms(threads);
      },
      () => {}
    );
    const unsubReset = subscribeToMyPresenceReset(firebaseUser.uid, () => {
      if (onlineNicknameRef.current !== 'Player') {
        setOnlineNickname('Player');
        setHasSavedNickname(false);
        void saveUserNickname(firebaseUser, 'Player', { markCustom: false }).catch(() => {});
      }
    });
    const unsubXpReset = subscribeToMyXpReset(
      firebaseUser.uid,
      (cmd) => {
        if (!cmd.resetNonceMs) return;
        const lastNonce = getAppliedUserXpNonce();
        if (cmd.resetNonceMs > lastNonce) {
          setAppliedUserXpNonce(cmd.resetNonceMs);
          const updated = resetArcadeXp({ alsoResetUnlocks: cmd.resetUnlocks });
          setArcadeState(updated);
          removeLeaderboardEntryFromCache(firebaseUser.uid);
          clearLeaderboardCache();
          if (cmd.resetUnlocks) {
            setBoardTheme((cur) =>
              cur === 'tournament' || cur === 'walnut' || cur === 'slate' ? cur : 'tournament'
            );
          }
        }
      },
      () => {}
    );
    const unsubStatOverride = subscribeToMyStatOverride(
      firebaseUser.uid,
      (cmd) => {
        if (cmd.overrideNonceMs > 0 && cmd.overrideNonceMs > getAppliedUserStatOverrideNonce()) {
          setAppliedUserStatOverrideNonce(cmd.overrideNonceMs);
          applyManualStatsToLocalStorage(cmd);
          setChessElo(loadChessElo());
          setArcadeState(loadArcadeState());
          if (cmd.nickname && cmd.nickname !== onlineNicknameRef.current) {
            setOnlineNickname(cmd.nickname);
            setHasSavedNickname(true);
            void saveUserNickname(firebaseUser, cmd.nickname, { markCustom: true }).catch(
              () => {}
            );
          }
          void syncMyLeaderboardEntry({
            user: firebaseUser,
            nickname: cmd.nickname || onlineNicknameRef.current,
            force: true,
            allowDecrease: true,
          });
        }
      },
      () => {}
    );
    return () => {
      unsubBan();
      unsubAlerts();
      unsubPms();
      unsubReset();
      unsubXpReset();
      unsubStatOverride();
    };
  }, [firebaseUser]);

  // Sync with cross-site global XP reset epoch
  useEffect(() => {
    const epoch = globalArcadeConfig.xpResetEpoch ?? 0;
    if (epoch > 0 && getAppliedGlobalXpEpoch() < epoch) {
      setAppliedGlobalXpEpoch(epoch);
      const updated = resetArcadeXp({ alsoResetUnlocks: globalArcadeConfig.xpResetUnlocks });
      setArcadeState(updated);
      removeLeaderboardEntryFromCache(firebaseUser?.uid ?? 'local');
      clearLeaderboardCache();
      if (globalArcadeConfig.xpResetUnlocks) {
        setBoardTheme((cur) =>
          cur === 'tournament' || cur === 'walnut' || cur === 'slate' ? cur : 'tournament'
        );
      }
    }
  }, [firebaseUser?.uid, globalArcadeConfig.xpResetEpoch, globalArcadeConfig.xpResetUnlocks]);

  // Keep arcadeState updated whenever XP changes locally and auto-sync leaderboard
  useEffect(() => {
    const handleXpChanged = () => {
      setArcadeState(loadArcadeState());
      if (firebaseUser && !(myBanRecordRef.current && isBanActive(myBanRecordRef.current, Date.now()))) {
        void syncMyLeaderboardEntry({
          user: firebaseUser,
          nickname: onlineNicknameRef.current,
        });
      }
    };
    window.addEventListener(ARCADE_XP_CHANGED_EVENT, handleXpChanged);
    return () => {
      window.removeEventListener(ARCADE_XP_CHANGED_EVENT, handleXpChanged);
    };
  }, [firebaseUser]);

  // Publish lightweight live player heartbeat across all deployments for admin visibility
  useEffect(() => {
    if (!firebaseUser) return;
    if (activeGame === 'hub' && !(myBanRecord && isBanActive(myBanRecord, Date.now()))) {
      void syncMyLeaderboardEntry({
        user: firebaseUser,
        nickname: onlineNickname,
      });
    }
    const sendBeat = () => {
      void publishOnlinePresence({
        user: firebaseUser,
        nickname: onlineNickname,
        activeGame: activeGame === 'casino' || activeGame === 'pixelpfad' || activeGame === 'metrodash' || activeGame === 'crownclash' || activeGame === 'leaderboards' ? 'hub' : activeGame,
      });
    };
    sendBeat();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendBeat();
      }
    }, 45_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendBeat();
      }
    };
    const onPageHide = () => {
      void clearOnlinePresence(firebaseUser.uid);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [activeGame, firebaseUser, onlineNickname]);

  // Live 1-minute (configurable) Update Mode countdown with single-shot auto-refresh (loop-safe)
  const triggerManualUpdateRefresh = useCallback(() => {
    const cycleKey =
      globalArcadeConfig.updatedAtMs > 0 ? String(globalArcadeConfig.updatedAtMs) : '';
    if (cycleKey) {
      try {
        window.sessionStorage.setItem('sq8_reloaded_update_key', cycleKey);
      } catch {
        // ignore storage failures
      }
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => {})
        .finally(() => window.location.reload());
      return;
    }
    window.location.reload();
  }, [globalArcadeConfig.updatedAtMs]);

  useEffect(() => {
    if (!globalArcadeConfig.updateModeActive || globalArcadeConfig.updatedAtMs <= 0) {
      setUpdateRemainingSeconds(null);
      return;
    }

    const cycleKey = String(globalArcadeConfig.updatedAtMs);
    try {
      if (window.sessionStorage.getItem('sq8_reloaded_update_key') === cycleKey) {
        setUpdateRemainingSeconds(null);
        return;
      }
    } catch {
      // continue if sessionStorage unavailable
    }

    const totalSec = Math.max(
      10,
      Math.min(300, Math.round(globalArcadeConfig.updateCountdownSeconds || 60))
    );
    const now = Date.now();
    const rawElapsedMs = now - globalArcadeConfig.updatedAtMs;

    // Ignore expired rollout cycles (> countdown + 45s) so late visitors don't get stuck reloading
    if (Math.abs(rawElapsedMs) <= 600_000 && rawElapsedMs > (totalSec + 45) * 1000) {
      setUpdateRemainingSeconds(null);
      return;
    }

    let startMs = globalArcadeConfig.updatedAtMs;
    if (Math.abs(rawElapsedMs) > 600_000) {
      if (!updateFallbackStartRef.current || updateFallbackStartRef.current.key !== cycleKey) {
        updateFallbackStartRef.current = { key: cycleKey, startMs: now };
      }
      startMs = updateFallbackStartRef.current.startMs;
    }

    let reloaded = false;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((startMs + totalSec * 1000 - Date.now()) / 1000));
      setUpdateRemainingSeconds(rem);
      if (rem <= 0 && !reloaded) {
        reloaded = true;
        triggerManualUpdateRefresh();
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [
    globalArcadeConfig.updateCountdownSeconds,
    globalArcadeConfig.updateModeActive,
    globalArcadeConfig.updatedAtMs,
    triggerManualUpdateRefresh,
  ]);

  useEffect(() => {
    if (!firebaseUser) {
      setOpenLobbyGames([]);
      setMyOnlineGames([]);
      return;
    }
    const unsubLobby = subscribeToOpenLobby((games) => setOpenLobbyGames(games), () => {});
    const unsubMy = subscribeToMyOnlineGames(firebaseUser.uid, (games) => setMyOnlineGames(games), () => {});
    return () => {
      unsubLobby();
      unsubMy();
    };
  }, [firebaseUser]);

  const handleSyncOnlineRoomNow = useCallback(async (silent = false) => {
    const current = activeOnlineGameRef.current;
    if (!current?.id) return;
    if (!silent) {
      setOnlineSyncStatus('syncing');
      setOnlineError(null);
    }
    try {
      const latest = await fetchOnlineGameFromServer(current.id);
      if (!latest) {
        setActiveOnlineGame(null);
        setOnlineSyncStatus('synced');
        return;
      }

      const localPlacement = chessRef.current.fen().split(' ')[0];
      const serverPlacement = latest.fen.split(' ')[0];
      const localDrifted =
        !isOnlineMoveSubmittingRef.current &&
        (localPlacement !== serverPlacement ||
          chessRef.current.turn() !== latest.turn ||
          moves.length !== latest.ply);

      const docChanged =
        latest.ply !== current.ply ||
        latest.status !== current.status ||
        latest.fen !== current.fen ||
        latest.drawOfferBy !== current.drawOfferBy ||
        latest.guestUid !== current.guestUid ||
        latest.winner !== current.winner;

      if (localDrifted) {
        lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
        setActiveOnlineGame({ ...latest });
      } else if (docChanged) {
        setActiveOnlineGame(latest);
      }

      setOnlineSyncStatus('synced');
    } catch {
      if (!silent) {
        setOnlineSyncStatus('error');
        setOnlineError('Unable to reach server — check your connection and tap Sync.');
      } else {
        setOnlineSyncStatus('reconnecting');
      }
    }
  }, [moves.length]);

  useEffect(() => {
    const roomId = activeOnlineGame?.id;
    if (!roomId || !firebaseUser) {
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      timeoutSubmittedForRoomRef.current = null;
      setOnlineSyncStatus('synced');
      return;
    }

    let retryTimer: number | null = null;
    const unsub = subscribeToOnlineGame(
      roomId,
      (updated: OnlineChessGame | null, meta: SnapshotMeta) => {
        if (!updated) {
          setActiveOnlineGame(null);
          return;
        }

        const applied = lastAppliedOnlineBoardRef.current;
        if (updated.id === applied.id && updated.ply < applied.ply && meta.fromCache) {
          setOnlineSyncStatus('reconnecting');
          return;
        }

        if (!isOnlineMoveSubmittingRef.current) {
          setOnlineSyncStatus(
            meta.hasPendingWrites ? 'syncing' : meta.fromCache ? 'reconnecting' : 'synced'
          );
        }
        setActiveOnlineGame(updated);
      },
      () => {
        setOnlineSyncStatus('reconnecting');
        if (retryTimer === null) {
          retryTimer = window.setTimeout(() => {
            setOnlineReconnectNonce((n) => n + 1);
            void handleSyncOnlineRoomNow(true);
          }, 2500);
        }
      }
    );

    return () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      unsub();
    };
  }, [activeOnlineGame?.id, firebaseUser, handleSyncOnlineRoomNow, onlineReconnectNonce]);

  useEffect(() => {
    if (gameMode !== 'online' || !activeOnlineGame?.id) return;
    const triggerSilentSync = () => {
      void handleSyncOnlineRoomNow(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentSync();
      }
    };
    window.addEventListener('focus', triggerSilentSync);
    window.addEventListener('online', triggerSilentSync);
    document.addEventListener('visibilitychange', onVisibility);

    const interval =
      activeOnlineGame.status === 'open' || activeOnlineGame.status === 'active'
        ? window.setInterval(triggerSilentSync, 12000)
        : null;

    return () => {
      window.removeEventListener('focus', triggerSilentSync);
      window.removeEventListener('online', triggerSilentSync);
      document.removeEventListener('visibilitychange', onVisibility);
      if (interval !== null) window.clearInterval(interval);
    };
  }, [activeOnlineGame?.id, activeOnlineGame?.status, gameMode, handleSyncOnlineRoomNow]);

  useEffect(() => {
    const roomId = activeOnlineGame?.id;
    const isChessParticipant = Boolean(
      activeOnlineGame &&
        firebaseUser &&
        (activeOnlineGame.hostUid === firebaseUser.uid ||
          activeOnlineGame.guestUid === firebaseUser.uid ||
          activeOnlineGame.whiteUid === firebaseUser.uid ||
          activeOnlineGame.blackUid === firebaseUser.uid)
    );
    if (!roomId || !firebaseUser || !isChessParticipant || gameMode !== 'online') {
      setOnlineChatMessages([]);
      setUnreadChatCount(0);
      lastSeenChatCountRef.current = 0;
      return;
    }
    const unsub = subscribeToOnlineChessChat(
      roomId,
      (msgs) => {
        setOnlineChatMessages(msgs);
        if (sidebarTab === 'chat') {
          lastSeenChatCountRef.current = msgs.length;
          setUnreadChatCount(0);
        } else if (msgs.length > lastSeenChatCountRef.current) {
          const newUnread = msgs
            .slice(lastSeenChatCountRef.current)
            .filter((m) => m.senderUid !== firebaseUser.uid).length;
          if (newUnread > 0) {
            setUnreadChatCount((prev) => prev + newUnread);
          }
          lastSeenChatCountRef.current = msgs.length;
        }
      },
      () => {}
    );
    return () => unsub();
  }, [
    activeOnlineGame?.blackUid,
    activeOnlineGame?.guestUid,
    activeOnlineGame?.hostUid,
    activeOnlineGame?.id,
    activeOnlineGame?.whiteUid,
    firebaseUser,
    gameMode,
    sidebarTab,
  ]);

  useEffect(() => {
    if (sidebarTab === 'chat') {
      lastSeenChatCountRef.current = onlineChatMessages.length;
      lastSeenLichessChatCountRef.current = lichessChatMessages.length;
      setUnreadChatCount(0);
    } else if (
      gameMode !== 'online' &&
      gameMode !== 'lichess' &&
      sidebarTab !== 'moves' &&
      sidebarTab !== 'coach' &&
      sidebarTab !== 'analysis'
    ) {
      setSidebarTab('moves');
    }
  }, [gameMode, lichessChatMessages.length, onlineChatMessages.length, sidebarTab]);

  // Lichess OAuth PKCE callback & boot account refresh
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const callbackRes = await handleLichessOAuthCallbackOnBoot();
      if (!mounted) return;
      if (callbackRes.handled) {
        if (callbackRes.auth) {
          setLichessAuth(callbackRes.auth);
          setLichessError(null);
        } else if (callbackRes.error) {
          setLichessError(callbackRes.error);
        }
        setGameMode('lichess');
        setActiveGame('chess');
        setActiveView('play');
        setChessPlayPhase('setup');
        return;
      }
      const existing = loadStoredLichessAuth();
      if (existing) {
        try {
          const freshAccount = await fetchLichessAccount(existing.token);
          if (!mounted) return;
          setLichessAuth(saveStoredLichessAuth(existing.token, freshAccount));
        } catch (err) {
          if (!mounted) return;
          const msg = err instanceof Error ? err.message : '';
          if (/401|unauthorized|invalid/i.test(msg)) {
            setLichessAuth(null);
          }
        }
      }
    })();
    const unsubscribeNativeOAuth = subscribeNativeLichessOAuthCallback({
      onProcessingChange: (busy) => {
        if (mounted) setLichessAuthBusy(busy);
      },
      onResult: (callbackRes) => {
        if (!mounted || !callbackRes.handled) return;
        if (callbackRes.auth) {
          setLichessAuth(callbackRes.auth);
          setLichessError(null);
        } else if (callbackRes.error) {
          setLichessError(callbackRes.error);
        }
        setGameMode('lichess');
        setActiveGame('chess');
        setActiveView('play');
        setChessPlayPhase('setup');
      },
    });
    return () => {
      mounted = false;
      unsubscribeNativeOAuth();
    };
  }, []);

  // Lichess global event stream + ongoing games
  useEffect(() => {
    const token = lichessAuth?.token;
    if (!token) {
      setLichessOngoingGames([]);
      setLichessChallenges([]);
      setActiveLichessGameId(null);
      setActiveLichessGame(null);
      setIsLichessSeeking(false);
      lichessSeekAbortRef.current?.abort();
      return;
    }

    let cancelled = false;
    lichessEventStreamStartRef.current = Date.now();

    void fetchOngoingLichessGames(token)
      .then((games) => {
        if (!cancelled) setLichessOngoingGames(games);
      })
      .catch(() => {});

    const unsub = subscribeLichessEvents(token, {
      onGameStart: (g) => {
        if (cancelled) return;
        setLichessOngoingGames((prev) => {
          const filtered = prev.filter((item) => item.gameId !== g.gameId);
          return [g, ...filtered];
        });
        void fetchOngoingLichessGames(token)
          .then((games) => {
            if (!cancelled) setLichessOngoingGames(games);
          })
          .catch(() => {});

        const shouldAutoOpen =
          lichessExpectingAutoOpenRef.current ||
          Date.now() - lichessEventStreamStartRef.current > 2000;
        if (shouldAutoOpen) {
          lichessExpectingAutoOpenRef.current = false;
          lichessSeekAbortRef.current?.abort();
          setIsLichessSeeking(false);
          setActiveLichessGameId(g.gameId);
          setGameMode('lichess');
          setActiveGame('chess');
          setActiveView('play');
          setChessPlayPhase('playing');
          setSidebarTab('moves');
        }
      },
      onGameFinish: (finishedId) => {
        if (cancelled) return;
        setLichessOngoingGames((prev) => prev.filter((g) => g.gameId !== finishedId));
        void fetchOngoingLichessGames(token)
          .then((games) => {
            if (!cancelled) setLichessOngoingGames(games);
          })
          .catch(() => {});
      },
      onChallenge: (ch) => {
        if (cancelled) return;
        setLichessChallenges((prev) => [ch, ...prev.filter((c) => c.id !== ch.id)]);
      },
      onChallengeCanceled: (chId) => {
        if (cancelled) return;
        setLichessChallenges((prev) => prev.filter((c) => c.id !== chId));
      },
      onChallengeDeclined: (chId) => {
        if (cancelled) return;
        setLichessChallenges((prev) => prev.filter((c) => c.id !== chId));
      },
      onError: (err) => {
        if (!cancelled && /401|unauthorized|invalid/i.test(err.message)) {
          setLichessError(err.message);
        }
      },
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [lichessAuth?.token]);

  // Lichess seek timer
  useEffect(() => {
    if (!isLichessSeeking) {
      setLichessSeekWaitSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLichessSeekWaitSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLichessSeeking]);

  // Subscribe to active Lichess game stream
  useEffect(() => {
    const token = lichessAuth?.token;
    if (!token || !activeLichessGameId) {
      setActiveLichessGame(null);
      setLichessChatMessages([]);
      lastSeenLichessChatCountRef.current = 0;
      return;
    }
    setLichessChatMessages([]);
    lastSeenLichessChatCountRef.current = 0;
    lastAppliedLichessRef.current = { id: '', moves: '', status: '' };

    const unsub = subscribeLichessGame(token, activeLichessGameId, {
      onUpdate: (state) => {
        setActiveLichessGame(state);
      },
      onChat: (msg) => {
        setLichessChatMessages((prev) => [...prev, msg]);
      },
      onError: (err) => {
        setLichessError(err.message);
      },
    });

    return () => {
      unsub();
    };
  }, [activeLichessGameId, lichessAuth?.token]);

  // Track unread Lichess chat messages
  useEffect(() => {
    if (gameMode !== 'lichess' || !activeLichessGame) return;
    const playerMsgs = lichessChatMessages.filter((m) => m.room === 'player');
    if (sidebarTab === 'chat') {
      lastSeenLichessChatCountRef.current = playerMsgs.length;
      setUnreadChatCount(0);
    } else if (playerMsgs.length > lastSeenLichessChatCountRef.current) {
      const myName = lichessAuth?.account.username.toLowerCase() ?? '';
      const added = playerMsgs
        .slice(lastSeenLichessChatCountRef.current)
        .filter((m) => m.username.toLowerCase() !== myName && m.username.toLowerCase() !== 'lichess')
        .length;
      if (added > 0) setUnreadChatCount((c) => c + added);
      lastSeenLichessChatCountRef.current = playerMsgs.length;
    }
  }, [activeLichessGame, gameMode, lichessAuth?.account.username, lichessChatMessages, sidebarTab]);

  // Apply authoritative Lichess game state to SquareEight board
  useEffect(() => {
    if (gameMode !== 'lichess' || !activeLichessGame) return;
    const g = activeLichessGame;

    if (variant !== 'standard') setVariant('standard');
    setVariantNote(g.variantKey !== 'standard' ? `${g.variantName} (Open on Lichess)` : null);
    if (startFen !== g.initialFen) setStartFen(g.initialFen);

    const mySide: PlayerColor = lichessMyColor ?? 'w';
    setHumanColor(mySide);
    const flipKey = `${g.gameId}:${mySide}`;
    if (lastFlippedLichessGameRef.current !== flipKey) {
      lastFlippedLichessGameRef.current = flipKey;
      setFlipped(mySide === 'b');
    }

    setClocksMs({
      w: Math.max(0, Math.round(g.wtime)),
      b: Math.max(0, Math.round(g.btime)),
    });

    const prevApplied = lastAppliedLichessRef.current;
    const isSameGame = prevApplied.id === g.gameId;
    const boardChanged =
      !isSameGame || prevApplied.moves !== g.moves || prevApplied.status !== g.status;

    if (boardChanged) {
      const prevPlyCount = isSameGame
        ? prevApplied.moves.trim().split(/\s+/).filter(Boolean).length
        : 0;
      const uciList = g.moves.trim().split(/\s+/).filter(Boolean);
      const replay = new Chess();
      try {
        replay.load(g.initialFen);
      } catch {
        try {
          replay.load(g.initialFen, { skipValidation: true });
        } catch {
          replay.reset();
        }
      }

      const rebuiltMoves: MoveRecord[] = [];
      for (const uci of uciList) {
        if (uci.length < 4) continue;
        try {
          const executed = replay.move({
            from: uci.slice(0, 2) as Square,
            to: uci.slice(2, 4) as Square,
            promotion: uci.length > 4 ? (uci[4] as PromotionPiece) : undefined,
          });
          rebuiltMoves.push({
            ply: rebuiltMoves.length + 1,
            san: executed.san,
            lan: executed.lan,
            from: executed.from,
            to: executed.to,
            fen: replay.fen(),
            color: executed.color,
            isCheck: safeIsCheck(replay),
            isCheckmate: replay.isCheckmate(),
            isCapture: executed.isCapture(),
            isCastle: executed.isKingsideCastle() || executed.isQueensideCastle(),
            isPromotion: executed.isPromotion(),
          });
        } catch {
          break;
        }
      }

      if (!isSameGame) {
        currentMatchIdRef.current = null;
        isLoadedArchiveRef.current = false;
      }

      chessRef.current = replay;
      setFen(replay.fen());
      setMoves(rebuiltMoves);
      setTurn(replay.turn());
      setIsCheck(safeIsCheck(replay));
      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setPremove(null);
      setHintArrow(null);
      setHintDrop(null);
      setCoachPlanArrow(null);
      setIsPlanningMode(false);
      setViewIndex(null);

      // Sound on incoming remote opponent move
      if (isSameGame && rebuiltMoves.length > prevPlyCount) {
        const lastRec = rebuiltMoves[rebuiltMoves.length - 1];
        if (lastRec && lastRec.color !== mySide) {
          if (g.status !== 'started' && g.status !== 'created') {
            playChessSound(g.winner ? 'gameover' : 'draw', soundEnabled);
          } else if (lastRec.isCheck) {
            playChessSound('check', soundEnabled);
          } else if (lastRec.isPromotion) {
            playChessSound('promote', soundEnabled);
          } else if (lastRec.isCastle) {
            playChessSound('castle', soundEnabled);
          } else if (lastRec.isCapture) {
            playChessSound('capture', soundEnabled);
          } else {
            playChessSound('move', soundEnabled);
          }
        }
      }

      lastAppliedLichessRef.current = {
        id: g.gameId,
        moves: g.moves,
        status: g.status,
      };
    }

    if (g.status === 'started' || g.status === 'created') {
      setGameResult(null);
    } else {
      const winner: PlayerColor | 'draw' =
        g.winner === 'white' ? 'w' : g.winner === 'black' ? 'b' : 'draw';
      const winnerName = winner === 'w' ? 'White' : winner === 'b' ? 'Black' : 'Draw';
      const statusResultMap: Record<
        string,
        { reason: GameResult['reason']; headline: string; detail: string }
      > = {
        mate: {
          reason: 'checkmate',
          headline: `${winnerName} wins by Checkmate`,
          detail: 'Checkmate recorded on Lichess.',
        },
        resign: {
          reason: 'resignation',
          headline: `${winnerName} wins by Resignation`,
          detail: 'Opponent resigned on Lichess.',
        },
        stalemate: {
          reason: 'stalemate',
          headline: 'Draw by Stalemate',
          detail: 'The side to move has no legal moves.',
        },
        outoftime: {
          reason: 'timeout',
          headline:
            winner === 'draw' ? 'Draw by Timeout' : `${winnerName} wins on Time`,
          detail: 'Clock flagged on Lichess server.',
        },
        timeout: {
          reason: 'timeout',
          headline:
            winner === 'draw' ? 'Draw by Timeout' : `${winnerName} wins on Time`,
          detail: 'Game timed out on Lichess.',
        },
        aborted: {
          reason: 'agreement',
          headline: 'Game Aborted',
          detail: 'The Lichess game was aborted.',
        },
        noStart: {
          reason: 'agreement',
          headline: 'Game Aborted',
          detail: 'First moves were not played in time.',
        },
        draw: {
          reason: 'agreement',
          headline: 'Draw on Lichess',
          detail: 'Ended in a draw on Lichess.',
        },
        cheat: {
          reason: 'resignation',
          headline: 'Game Ended (Fair Play)',
          detail: 'Lichess ended this game due to a Fair-Play check.',
        },
      };
      const mapped = statusResultMap[g.status] ?? {
        reason: 'agreement' as const,
        headline: winner === 'draw' ? 'Lichess Game Drawn' : `${winnerName} wins on Lichess`,
        detail: `Finished (${g.status}).`,
      };
      setGameResult({
        winner,
        reason: mapped.reason,
        headline: mapped.headline,
        detail: mapped.detail,
      });
    }
  }, [activeLichessGame, gameMode, lichessMyColor, soundEnabled, startFen, variant]);

  useEffect(() => {
    if (!firebaseUser || !activeOnlineGame || activeOnlineGame.status !== 'finished') {
      setRematchRoom(null);
      return;
    }
    const rematchId = getDeterministicRematchId(activeOnlineGame.id);
    const unsub = subscribeToOnlineGame(rematchId, (rm) => setRematchRoom(rm), () => {});
    return () => unsub();
  }, [activeOnlineGame?.id, activeOnlineGame?.status, firebaseUser]);

  useEffect(() => {
    if (gameMode !== 'online' || !activeOnlineGame) return;
    const g = activeOnlineGame;
    if (variant !== g.variant) setVariant(g.variant);
    if (crazyhouseSetup !== g.crazyhouseSetup) setCrazyhouseSetup(g.crazyhouseSetup);
    if (startFen !== g.startFen) setStartFen(g.startFen);
    if (timeControlId !== g.timeControlId) setTimeControlId(g.timeControlId);

    const myColor = firebaseUser
      ? g.whiteUid === firebaseUser.uid
        ? 'w'
        : g.blackUid === firebaseUser.uid
        ? 'b'
        : null
      : null;
    if (myColor) {
      setHumanColor(myColor);
      const flipKey = `${g.id}:${myColor}`;
      if (lastFlippedRoomIdRef.current !== flipKey) {
        lastFlippedRoomIdRef.current = flipKey;
        setFlipped(myColor === 'b');
      }
    }

    const prevBoard = lastAppliedOnlineBoardRef.current;
    const isSameRoom = prevBoard.id === g.id;
    const boardChanged =
      !isSameRoom ||
      prevBoard.ply !== g.ply ||
      prevBoard.fen !== g.fen ||
      prevBoard.status !== g.status;

    if (boardChanged) {
      const decodedMoves = g.moves.map(decodeMoveRecordToken);
      let replay =
        g.variant === 'crazyhouse'
          ? replayCrazyhouseChess(g.startFen, decodedMoves)
          : g.variant === 'bomb'
            ? replayBombChess(g.startFen, decodedMoves)
            : (() => {
                const r = new Chess();
                try {
                  r.load(g.startFen);
                } catch {
                  try {
                    r.load(g.startFen, { skipValidation: true });
                  } catch {
                    r.reset();
                  }
                }
                for (const rec of decodedMoves) {
                  let moved = false;
                  if (rec.from && rec.to) {
                    try {
                      const promo =
                        rec.lan.length > 4 ? (rec.lan[4] as PromotionPiece) : undefined;
                      r.move({
                        from: rec.from as Square,
                        to: rec.to as Square,
                        promotion: promo,
                      });
                      moved = true;
                    } catch {
                      moved = false;
                    }
                  }
                  if (!moved) {
                    try {
                      r.move(rec.lan);
                      moved = true;
                    } catch {
                      try {
                        r.move(rec.san);
                        moved = true;
                      } catch {
                        if (rec.fen) {
                          try {
                            r.load(rec.fen, { skipValidation: true });
                            moved = true;
                          } catch {
                            moved = false;
                          }
                        }
                      }
                    }
                  }
                  if (!moved) break;
                }
                return r;
              })();

      // Authoritative server FEN reconciliation if local replay diverges
      if (g.fen && decodedMoves.length === g.ply) {
        const localPlacement = replay.fen().split(' ')[0];
        const serverPlacement = g.fen.split(' ')[0];
        if (localPlacement !== serverPlacement || replay.turn() !== g.turn) {
          const latestRec = decodedMoves[decodedMoves.length - 1];
          const suspectUid = latestRec
            ? latestRec.color === 'w'
              ? g.whiteUid
              : g.blackUid
            : g.hostUid;
          if (suspectUid && firebaseUser && suspectUid !== firebaseUser.uid && g.status === 'active') {
            recordChessBugAbuseAttempt({
              code: 'tampered-room-state',
              reportedUid: suspectUid,
              reportedName: suspectUid === g.hostUid ? g.hostName : g.guestName,
              gameId: g.id,
              detail: `Ply ${g.ply} replay diverged from server FEN.`,
            });
          }
          const authChess = new Chess();
          try {
            authChess.load(g.fen, { skipValidation: true });
            replay = authChess;
          } catch {
            // keep replay if FEN load somehow fails
          }
        }
      }

      chessRef.current = replay;
      setFen(replay.fen());
      setMoves(decodedMoves);
      setTurn(replay.turn());
      setIsCheck(safeIsCheck(replay));
      setClocksMs({
        w: Math.min(3600000, Math.max(0, Math.round(g.whiteClockMs))),
        b: Math.min(3600000, Math.max(0, Math.round(g.blackClockMs))),
      });
      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setPremove(null);
      setHintArrow(null);
      setHintDrop(null);
      setViewIndex(null);

      // Play remote opponent move audio cleanly
      if (isSameRoom && prevBoard.ply >= 0 && g.ply > prevBoard.ply) {
        const latestRec = decodedMoves[decodedMoves.length - 1];
        if (latestRec && latestRec.color !== myColor) {
          if (g.variant === 'bomb' && latestRec.isCapture) {
            playChessSound('explosion', soundEnabled);
          } else if (g.status === 'finished') {
            playChessSound(g.winner === 'draw' ? 'draw' : 'gameover', soundEnabled);
          } else if (latestRec.isCheck) {
            playChessSound('check', soundEnabled);
          } else if (latestRec.isPromotion) {
            playChessSound('promote', soundEnabled);
          } else if (latestRec.isCastle) {
            playChessSound('castle', soundEnabled);
          } else if (latestRec.isCapture) {
            playChessSound('capture', soundEnabled);
          } else {
            playChessSound('move', soundEnabled);
          }
          if (
            g.variant !== 'crazyhouse' &&
            g.variant !== 'bomb' &&
            g.variant !== 'fog-of-war'
          ) {
            const oppFenBefore =
              decodedMoves.length >= 2
                ? decodedMoves[decodedMoves.length - 2].fen
                : g.startFen;
            if (isTacticalSacrifice(oppFenBefore, latestRec.lan)) {
              setPendingRookSacCheck({
                fenBefore: oppFenBefore,
                fenAfter: latestRec.fen,
                lan: latestRec.lan,
                san: latestRec.san,
                color: latestRec.color,
              });
            }
          }
        }
      }

      lastAppliedOnlineBoardRef.current = {
        id: g.id,
        ply: g.ply,
        fen: g.fen,
        status: g.status,
      };
    }

    if (g.status === 'finished') {
      const winnerName = g.winner === 'w' ? 'White' : g.winner === 'b' ? 'Black' : 'Draw';
      setGameResult({
        winner: (g.winner === 'w' || g.winner === 'b' || g.winner === 'draw' ? g.winner : 'draw'),
        reason: (g.endReason as any) || 'agreement',
        headline: g.endHeadline || `${winnerName} wins online match`,
        detail: g.endDetail || `Finished via ${g.endReason}`,
      });
    } else {
      setGameResult(null);
    }
  }, [activeOnlineGame, crazyhouseSetup, firebaseUser, gameMode, soundEnabled, startFen, timeControlId, variant]);

  const handleCreateOnlineChallenge = async (visibility: OnlineVisibility) => {
    if (!firebaseUser) return;
    if (isBanActive(myBanRecord)) {
      setOnlineError(`Online access suspended: ${myBanRecord?.reason || 'Moderator action'}`);
      return;
    }
    if (globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    if (firebaseUser.isAnonymous && !globalArcadeConfig.guestPlayEnabled) {
      setOnlineError('Guest online play is paused by an administrator — please sign in with Google.');
      return;
    }
    if (visibility === 'public' && !globalArcadeConfig.publicLobbiesEnabled) {
      setOnlineError('Public matchmaking lobbies are paused by an administrator. Use Friend Link instead.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const created = await createOnlineChallenge({
        user: firebaseUser,
        nickname: onlineNickname,
        visibility,
        sideChoice,
        variant,
        crazyhouseSetup,
        timeControlId,
      });
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      setActiveOnlineGame(created);
      setGameMode('online');
      setActiveGame('chess');
      setActiveView('play');
      setChessPlayPhase('playing');
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create challenge.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinOnlineByCode = async (code: string) => {
    if (!firebaseUser) return;
    if (isBanActive(myBanRecord)) {
      setOnlineError(`Online access suspended: ${myBanRecord?.reason || 'Moderator action'}`);
      return;
    }
    if (globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin) {
      setOnlineError('Online multiplayer is temporarily frozen by an administrator.');
      return;
    }
    if (firebaseUser.isAnonymous && !globalArcadeConfig.guestPlayEnabled) {
      setOnlineError('Guest online play is paused by an administrator — please sign in with Google.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const joined = await joinOnlineChallenge(code, firebaseUser, onlineNickname);
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      setActiveOnlineGame(joined);
      setGameMode('online');
      setActiveGame('chess');
      setActiveView('play');
      setChessPlayPhase('playing');
      setPendingInviteGame(null);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleAcceptOnlineChallenge = async (gameId: string) => {
    await handleJoinOnlineByCode(gameId);
  };

  const handleCancelOnlineChallenge = async (gameId: string) => {
    setOnlineBusy(true);
    const wasActiveRoom = activeOnlineGame?.id === gameId;
    const previousRoom = activeOnlineGame;
    if (wasActiveRoom) {
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      lastFlippedRoomIdRef.current = null;
      setActiveOnlineGame(null);
      setOnlineChatMessages([]);
      setUnreadChatCount(0);
    }
    try {
      await cancelOnlineChallenge(gameId);
    } catch (err) {
      if (wasActiveRoom && previousRoom) {
        setActiveOnlineGame(previousRoom);
      }
      setOnlineError(err instanceof Error ? err.message : 'Failed to cancel.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleOpenExistingOnlineGame = (game: OnlineChessGame) => {
    lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
    setActiveOnlineGame(game);
    setGameMode('online');
    setActiveGame('chess');
    setActiveView('play');
    setChessPlayPhase('playing');
    setPendingInviteGame(null);
    void fetchOnlineGameFromServer(game.id)
      .then((fresh) => {
        if (fresh) setActiveOnlineGame(fresh);
      })
      .catch(() => {});
  };

  const handleSignInGuest = async () => {
    if (!globalArcadeConfig.guestPlayEnabled) {
      setOnlineError('Guest login is currently paused by an administrator — please sign in with Google.');
      return;
    }
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const guest = await signInGuestAnonymously();
      setFirebaseUser(guest);
      const nick = await loadUserNickname(guest);
      setOnlineNickname(nick);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('admin-restricted-operation') || msg.includes('CONFIGURATION_NOT_FOUND')) {
        setOnlineError(
          'Anonymous sign-in must be enabled in Firebase Console (Authentication → Sign-in method → Anonymous → Enable).'
        );
      } else {
        setOnlineError(`Guest login notice: ${msg}`);
      }
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveActiveOnlineRoom = () => {
    lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
    lastFlippedRoomIdRef.current = null;
    setActiveOnlineGame(null);
    setPendingInviteGame(null);
    setOnlineChatMessages([]);
    setUnreadChatCount(0);
  };

  const handleRequestOnlineRematch = async () => {
    if (!firebaseUser || !activeOnlineGame) return;
    setOnlineBusy(true);
    try {
      const rm = await requestOrJoinRematch(activeOnlineGame, firebaseUser, onlineNickname);
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      setActiveOnlineGame(rm);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to request rematch.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleOfferOnlineDraw = async () => {
    if (!activeOnlineGame || activeOnlineGame.status !== 'active' || !firebaseUser) return;
    const myColor =
      activeOnlineGame.whiteUid === firebaseUser.uid
        ? 'w'
        : activeOnlineGame.blackUid === firebaseUser.uid
          ? 'b'
          : null;
    if (!myColor) return;
    try {
      await sendOnlineDrawOffer(
        activeOnlineGame.id,
        activeOnlineGame.drawOfferBy === myColor ? '' : myColor
      );
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Offer draw failed');
    }
  };

  const handleAcceptOnlineDraw = async () => {
    if (!activeOnlineGame || !firebaseUser) return;
    const myColor =
      activeOnlineGame.whiteUid === firebaseUser.uid
        ? 'w'
        : activeOnlineGame.blackUid === firebaseUser.uid
          ? 'b'
          : null;
    const oppColor = myColor === 'w' ? 'b' : myColor === 'b' ? 'w' : null;
    if (!myColor || !oppColor || activeOnlineGame.drawOfferBy !== oppColor) {
      recordChessBugAbuseAttempt({
        code: 'unilateral-draw',
        reportedUid: firebaseUser.uid,
        reportedName: onlineNicknameRef.current,
        gameId: activeOnlineGame.id,
        detail: `Tried to accept draw without active opponent offer (drawOfferBy='${activeOnlineGame.drawOfferBy}').`,
      });
      setOnlineError('No active draw offer from your opponent.');
      return;
    }
    try {
      const finished = await finishOnlineGame({
        gameId: activeOnlineGame.id,
        winner: 'draw',
        reason: 'agreement',
        headline: 'Draw by Agreement',
        detail: 'Both players agreed to a draw.',
        whiteClockMs: Math.round(clocksMsRef.current.w),
        blackClockMs: Math.round(clocksMsRef.current.b),
      });
      if (finished) setActiveOnlineGame(finished);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Accept draw failed');
    }
  };

  const handleDeclineOnlineDraw = async () => {
    if (!activeOnlineGame) return;
    try {
      await sendOnlineDrawOffer(activeOnlineGame.id, '');
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Decline draw failed');
    }
  };

  // Lichess Live Handlers
  const handleStartLichessPkce = async () => {
    setLichessAuthBusy(true);
    setLichessError(null);
    try {
      await startLichessPkceLogin();
      if (isNativeApp()) {
        setLichessAuthBusy(false);
      }
    } catch (err) {
      setLichessAuthBusy(false);
      setLichessError(err instanceof Error ? err.message : 'Failed to open Lichess login.');
    }
  };

  const handleConnectLichessToken = async (rawToken: string) => {
    setLichessAuthBusy(true);
    setLichessError(null);
    try {
      const saved = await verifyAndSaveLichessToken(rawToken);
      setLichessAuth(saved);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Invalid Lichess token.');
    } finally {
      setLichessAuthBusy(false);
    }
  };

  const handleDisconnectLichess = async () => {
    const tok = lichessAuth?.token;
    lichessSeekAbortRef.current?.abort();
    setIsLichessSeeking(false);
    setActiveLichessGameId(null);
    setActiveLichessGame(null);
    setLichessOngoingGames([]);
    setLichessChallenges([]);
    setLichessError(null);
    setLichessAuth(null);
    if (tok) {
      await revokeLichessToken(tok);
    }
  };

  const handleRefreshLichessLobby = async () => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    setLichessError(null);
    try {
      const games = await fetchOngoingLichessGames(lichessAuth.token);
      setLichessOngoingGames(games);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Unable to refresh Lichess lobby.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleStartLichessSeek = (params: {
    rated: boolean;
    timeMin: number;
    incrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => {
    if (!lichessAuth?.token) return;
    lichessSeekAbortRef.current?.abort();
    const controller = new AbortController();
    lichessSeekAbortRef.current = controller;
    lichessExpectingAutoOpenRef.current = true;
    setIsLichessSeeking(true);
    setLichessError(null);

    void createLichessSeek(lichessAuth.token, { ...params, variant: 'standard' }, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          setIsLichessSeeking(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setIsLichessSeeking(false);
        lichessExpectingAutoOpenRef.current = false;
        setLichessError(err instanceof Error ? err.message : 'Lichess seek failed.');
      });
  };

  const handleCancelLichessSeek = () => {
    lichessSeekAbortRef.current?.abort();
    lichessSeekAbortRef.current = null;
    lichessExpectingAutoOpenRef.current = false;
    setIsLichessSeeking(false);
  };

  const handleChallengeLichessUser = async (params: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    setLichessError(null);
    lichessExpectingAutoOpenRef.current = true;
    try {
      const ch = await challengeLichessUser(lichessAuth.token, params.username, {
        rated: params.rated,
        clockLimitSec: params.clockLimitSec,
        clockIncrementSec: params.clockIncrementSec,
        color: params.color,
      });
      if (ch && ch.id) {
        setLichessChallenges((prev) => [ch, ...prev.filter((item) => item.id !== ch.id)]);
      }
    } catch (err) {
      lichessExpectingAutoOpenRef.current = false;
      setLichessError(err instanceof Error ? err.message : 'Failed to send challenge.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleChallengeLichessAi = async (params: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    setLichessError(null);
    lichessExpectingAutoOpenRef.current = true;
    try {
      const res = await challengeLichessAi(lichessAuth.token, params);
      if (res.id) {
        setActiveLichessGameId(res.id);
        setGameMode('lichess');
        setActiveGame('chess');
        setActiveView('play');
        setChessPlayPhase('playing');
        setSidebarTab('moves');
      }
    } catch (err) {
      lichessExpectingAutoOpenRef.current = false;
      setLichessError(err instanceof Error ? err.message : 'Failed to challenge Lichess AI.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleAcceptLichessChallenge = async (challengeId: string) => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    setLichessError(null);
    lichessExpectingAutoOpenRef.current = true;
    try {
      await acceptLichessChallenge(lichessAuth.token, challengeId);
      setLichessChallenges((prev) => prev.filter((c) => c.id !== challengeId));
      setActiveLichessGameId(challengeId);
      setGameMode('lichess');
      setActiveGame('chess');
      setActiveView('play');
      setChessPlayPhase('playing');
      setSidebarTab('moves');
    } catch (err) {
      lichessExpectingAutoOpenRef.current = false;
      setLichessError(err instanceof Error ? err.message : 'Could not accept Lichess challenge.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleDeclineLichessChallenge = async (challengeId: string) => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    try {
      await declineLichessChallenge(lichessAuth.token, challengeId);
      setLichessChallenges((prev) => prev.filter((c) => c.id !== challengeId));
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Could not decline challenge.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleCancelLichessChallenge = async (challengeId: string) => {
    if (!lichessAuth?.token) return;
    setLichessBusy(true);
    try {
      await cancelLichessChallenge(lichessAuth.token, challengeId);
      setLichessChallenges((prev) => prev.filter((c) => c.id !== challengeId));
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Could not cancel challenge.');
    } finally {
      setLichessBusy(false);
    }
  };

  const handleOpenLichessGame = (gameId: string) => {
    setLichessError(null);
    setActiveLichessGameId(gameId);
    setGameMode('lichess');
    setActiveGame('chess');
    setActiveView('play');
    setChessPlayPhase('playing');
    setSidebarTab('moves');
  };

  const handleLeaveActiveLichessGame = () => {
    setChessPlayPhase('setup');
  };

  const handleOfferLichessDraw = async () => {
    if (!lichessAuth?.token || !activeLichessGame) return;
    try {
      await handleLichessDraw(lichessAuth.token, activeLichessGame.gameId, true);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Could not offer draw on Lichess.');
    }
  };

  const handleDeclineLichessDraw = async () => {
    if (!lichessAuth?.token || !activeLichessGame) return;
    try {
      await handleLichessDraw(lichessAuth.token, activeLichessGame.gameId, false);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Could not decline draw.');
    }
  };

  const handleClaimLichessVictory = async () => {
    if (!lichessAuth?.token || !activeLichessGame) return;
    try {
      await claimLichessVictory(lichessAuth.token, activeLichessGame.gameId);
    } catch (err) {
      setLichessError(err instanceof Error ? err.message : 'Cannot claim victory yet.');
    }
  };

  const handleSendLichessChat = async (text: string) => {
    if (!lichessAuth?.token || !activeLichessGame) return;
    await sendLichessChat(lichessAuth.token, activeLichessGame.gameId, text, 'player');
  };

  // Archive & progress persistence
  const [savedMatches, setSavedMatches] = useState<SavedMatch[]>(() => loadSavedMatches());
  const [defeatedBots, setDefeatedBots] = useState<BotId[]>(() => loadDefeatedBots());
  const [defeatedLevels, setDefeatedLevels] = useState<StockfishLevelNumber[]>(() =>
    loadDefeatedLevels()
  );
  const [chessElo, setChessElo] = useState<StoredChessElo>(() => loadChessElo());
  const [lastMatchEloDelta, setLastMatchEloDelta] = useState<{
    delta: number;
    prevRating: number;
    nextRating: number;
    opponentRating: number;
  } | null>(null);

  const refreshArchiveData = useCallback(() => {
    setSavedMatches(loadSavedMatches());
    setDefeatedBots(loadDefeatedBots());
    setDefeatedLevels(loadDefeatedLevels());
    setChessElo(loadChessElo());
    setArcadeState(loadArcadeState());
    if (firebaseUser) {
      void syncMyLeaderboardEntry({
        user: firebaseUser,
        nickname: onlineNicknameRef.current,
      });
    }
  }, [firebaseUser]);

  useEffect(() => {
    setArcadeState(loadArcadeState());
  }, [activeGame]);

  // Follow device / iPad dark mode changes live when themeMode is 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    setSystemPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const effectiveDarkMode = themeMode === 'system' ? systemPrefersDark : themeMode === 'dark';

  const handleToggleDarkMode = useCallback(() => {
    setThemeMode(effectiveDarkMode ? 'light' : 'dark');
  }, [effectiveDarkMode]);

  const handleSetThemeMode = useCallback((nextMode: ThemeMode) => {
    setThemeMode(nextMode);
  }, []);

  // Persist UI preferences & sync <html>.dark + color-scheme + meta theme-color + data-accent
  useEffect(() => {
    const root = document.documentElement;
    if (effectiveDarkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    root.style.colorScheme = effectiveDarkMode ? 'dark' : 'light';
    root.setAttribute('data-accent', accentColor);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', effectiveDarkMode ? '#0E0E0D' : '#F7F6F2');
    }

    const prevPrefs = loadPreferences();
    savePreferences({
      ...prevPrefs,
      darkMode: effectiveDarkMode,
      themeMode,
      accentColor,
      soundEnabled,
      boardTheme,
      pieceSet,
      skiLegacyPhysics,
      animationSpeed,
    });
  }, [
    accentColor,
    animationSpeed,
    boardTheme,
    effectiveDarkMode,
    pieceSet,
    skiLegacyPhysics,
    soundEnabled,
    themeMode,
  ]);

  // Listen for global +XP toast notifications
  useEffect(() => {
    let hideTimer: number | null = null;
    const handleXpToast = (e: Event) => {
      const detail = (e as CustomEvent<{ amount?: number; reason?: string }>).detail;
      if (!detail) return;
      const amount = detail.amount ?? 0;
      const reason = detail.reason;
      if (amount <= 0 && !reason) return;
      setXpToast({ id: Date.now(), amount, reason });
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        setXpToast(null);
      }, 3200);
    };
    window.addEventListener(ARCADE_XP_TOAST_EVENT, handleXpToast);
    return () => {
      window.removeEventListener(ARCADE_XP_TOAST_EVENT, handleXpToast);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, []);

  // Terminate worker on unmount
  useEffect(() => {
    return () => {
      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      coachPlanAbortRef.current?.abort();
      stockfishService.terminate();
    };
  }, []);

  const currentLevelConfig = useMemo(
    () => STOCKFISH_LEVELS.find((l) => l.level === stockfishLevel) ?? STOCKFISH_LEVELS[3],
    [stockfishLevel]
  );

  const currentBot = useMemo(
    () => BOT_PROFILES.find((b) => b.id === selectedBotId) ?? BOT_PROFILES[2],
    [selectedBotId]
  );

  const currentCoach = useMemo(
    () => COACH_PROFILES.find((c) => c.id === selectedCoachId) ?? COACH_PROFILES[1],
    [selectedCoachId]
  );

  const currentCoachLevelConfig = useMemo<StockfishLevelConfig>(
    () => ({
      level: 1,
      name: currentCoach.name,
      eloLabel: currentCoach.eloLabel,
      numericElo: currentCoach.numericElo,
      skillLevel: currentCoach.skillLevel,
      depth: currentCoach.depth,
      movetime: currentCoach.movetime,
    }),
    [currentCoach]
  );

  const currentTimeControl = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[4],
    [timeControlId]
  );

  const openingInfo = useMemo(() => {
    if (startFen !== INITIAL_FEN) return null;
    return detectOpening(moves);
  }, [moves, startFen]);

  const activeCoachLine = useMemo(
    () => (activeCoachLineId ? OPENING_COACH_LINES.find((l) => l.id === activeCoachLineId) ?? null : null),
    [activeCoachLineId]
  );

  const coachMatchedCount = useMemo(() => {
    if (!activeCoachLine) return 0;
    let count = 0;
    for (let i = 0; i < Math.min(moves.length, activeCoachLine.steps.length); i++) {
      const step = activeCoachLine.steps[i];
      if (moves[i].lan === step.lan || moves[i].san === step.san) {
        count++;
      } else {
        break;
      }
    }
    return count;
  }, [activeCoachLine, moves]);

  const isCoachDeviated = Boolean(
    activeCoachLine &&
      moves.length > coachMatchedCount &&
      coachMatchedCount < activeCoachLine.steps.length
  );

  useEffect(() => {
    if (!activeCoachLine) {
      setCoachDeviatedAtPly(null);
      return;
    }
    if (isCoachDeviated) {
      setCoachDeviatedAtPly(coachMatchedCount);
    } else {
      setCoachDeviatedAtPly(null);
    }
  }, [activeCoachLine, coachMatchedCount, isCoachDeviated]);

  // Save finished game & update defeated checklist + Chess Elo once per finished match
  useEffect(() => {
    if (!gameResult) return;
    if (isLoadedArchiveRef.current) return;
    if (currentMatchIdRef.current) return;
    if (moves.length === 0) return;

    const matchId = createMatchId();
    currentMatchIdRef.current = matchId;

    const onlineOpponentName =
      activeOnlineGame && firebaseUser
        ? activeOnlineGame.hostUid === firebaseUser.uid
          ? activeOnlineGame.guestName || 'Online Opponent'
          : activeOnlineGame.hostName || 'Online Opponent'
        : 'Online Opponent';

    const lichessOpponentName =
      activeLichessGame && lichessMyColor
        ? lichessMyColor === 'w'
          ? activeLichessGame.black.name
          : activeLichessGame.white.name
        : 'Lichess Opponent';

    const opponentLabel =
      gameMode === 'two-player'
        ? '2-Player Local'
        : gameMode === 'online'
          ? onlineOpponentName
          : gameMode === 'lichess'
            ? `${lichessOpponentName} (Lichess)`
            : opponentKind === 'coach'
              ? `${currentCoach.name} (Coach ${currentCoach.eloLabel})`
              : opponentKind === 'bot'
                ? `${currentBot.name} (${currentBot.eloLabel})`
                : `Stockfish Lv ${currentLevelConfig.level} · ${currentLevelConfig.name}`;

    let eloDelta: number | undefined;
    let eloAfter: number | undefined;
    if ((gameMode === 'stockfish' && opponentKind !== 'coach') || gameMode === 'online') {
      const opponentRating =
        gameMode === 'online'
          ? DEFAULT_CHESS_ELO
          : opponentKind === 'bot'
            ? currentBot.numericElo
            : currentLevelConfig.numericElo;
      const outcome: 'win' | 'draw' | 'loss' =
        gameResult.winner === 'draw'
          ? 'draw'
          : gameResult.winner === humanColor
            ? 'win'
            : 'loss';
      const eloRes = recordChessEloResult({
        opponentRating,
        opponentLabel,
        outcome,
      });
      setChessElo(eloRes.state);
      setLastMatchEloDelta({
        delta: eloRes.delta,
        prevRating: eloRes.prevRating,
        nextRating: eloRes.nextRating,
        opponentRating: eloRes.opponentRating,
      });
      eloDelta = eloRes.delta;
      eloAfter = eloRes.nextRating;
    }

    const record: SavedMatch = {
      id: matchId,
      playedAt: new Date().toISOString(),
      mode: gameMode,
      opponentKind: gameMode === 'stockfish' ? opponentKind : undefined,
      opponentLabel,
      stockfishLevel:
        gameMode === 'stockfish' && opponentKind === 'stockfish'
          ? currentLevelConfig.level
          : undefined,
      botId: gameMode === 'stockfish' && opponentKind === 'bot' ? currentBot.id : undefined,
      variant,
      crazyhouseSetup: variant === 'crazyhouse' ? crazyhouseSetup : undefined,
      openingEco: openingInfo?.eco,
      openingName: openingInfo?.name,
      winner: gameResult.winner,
      reason: gameResult.reason,
      headline: gameResult.headline,
      humanColor,
      movesCount: moves.length,
      startFen,
      moves,
      pgn: (() => {
        if (variant === 'bomb' || variant === 'crazyhouse') {
          const pairs: string[] = [];
          for (let i = 0; i < moves.length; i += 2) {
            const num = Math.floor(i / 2) + 1;
            const wSan = moves[i]?.san ?? '';
            const bSan = moves[i + 1]?.san;
            pairs.push(bSan ? `${num}. ${wSan} ${bSan}` : `${num}. ${wSan}`);
          }
          return `[Variant "${variant === 'bomb' ? 'Atomic' : 'Crazyhouse'}"]\n${pairs.join(' ')}`;
        }
        try {
          return chessRef.current.pgn();
        } catch {
          return '';
        }
      })(),
      eloDelta,
      eloAfter,
    };

    setSavedMatches(saveMatchToHistory(record));
    if (firebaseUser) {
      void syncMyLeaderboardEntry({
        user: firebaseUser,
        nickname: onlineNickname,
      });
    }
    if (firebaseUser && gameMode !== 'online' && gameMode !== 'lichess') {
      void publishSingleplayerMatch(firebaseUser, {
        ...record,
        nickname: onlineNickname,
        id: singleplayerSessionIdRef.current || record.id,
        isExistingLiveGame: Boolean(singleplayerSessionIdRef.current),
        currentFen: chessRef.current.fen(),
        turn: chessRef.current.turn(),
        lastMoveSan: moves[moves.length - 1]?.san || '',
      });
    }

    if (
      gameMode === 'stockfish' &&
      opponentKind !== 'coach' &&
      gameResult.winner === humanColor
    ) {
      if (opponentKind === 'bot') {
        setDefeatedBots(markBotDefeated(currentBot.id));
      } else {
        setDefeatedLevels(markLevelDefeated(currentLevelConfig.level));
      }
      setArcadeState(recordDailyProgress({ addChessWins: 1, bonusXp: 40 }));
    }
  }, [
    activeLichessGame,
    activeOnlineGame,
    crazyhouseSetup,
    currentBot.eloLabel,
    currentBot.id,
    currentBot.name,
    currentBot.numericElo,
    currentCoach.eloLabel,
    currentCoach.name,
    currentLevelConfig.level,
    currentLevelConfig.name,
    currentLevelConfig.numericElo,
    firebaseUser,
    gameMode,
    gameResult,
    humanColor,
    lichessMyColor,
    moves,
    onlineNickname,
    openingInfo,
    opponentKind,
    startFen,
    variant,
  ]);

  // Real-time live sync of active singleplayer & bot chess games for admin spectating
  useEffect(() => {
    if (!firebaseUser) return;
    if (activeGame !== 'chess' || activeView !== 'play' || chessPlayPhase !== 'playing') return;
    if (gameMode === 'online' || gameMode === 'lichess' || isLoadedArchiveRef.current || gameResult) return;
    if (moves.length === 0) return;

    if (!singleplayerSessionIdRef.current) {
      singleplayerSessionIdRef.current = generateLiveSessionId('SP');
    }

    const opponentLabel =
      gameMode === 'two-player'
        ? '2-Player Local'
        : opponentKind === 'coach'
          ? `${currentCoach.name} (Coach ${currentCoach.eloLabel})`
          : opponentKind === 'bot'
            ? `${currentBot.name} (${currentBot.eloLabel})`
            : `Stockfish Lv ${currentLevelConfig.level} · ${currentLevelConfig.name}`;

    void syncLiveSingleplayerMatch(firebaseUser, {
      id: singleplayerSessionIdRef.current,
      nickname: onlineNickname,
      mode: gameMode,
      opponentLabel,
      humanColor,
      startFen,
      currentFen: fen,
      turn,
      movesCount: moves.length,
      moves,
      lastMoveSan: moves[moves.length - 1]?.san || '',
    });
  }, [
    activeGame,
    activeView,
    chessPlayPhase,
    currentBot.eloLabel,
    currentBot.name,
    currentCoach.eloLabel,
    currentCoach.name,
    currentLevelConfig.level,
    currentLevelConfig.name,
    fen,
    firebaseUser,
    gameMode,
    gameResult,
    humanColor,
    moves,
    onlineNickname,
    opponentKind,
    startFen,
    turn,
  ]);

  // Active move timer / chess clock tick
  useEffect(() => {
    if (activeGame !== 'chess' || activeView !== 'play' || chessPlayPhase !== 'playing') return;
    if (gameMode === 'online' && activeOnlineGame?.status !== 'active') return;
    if (gameMode === 'lichess') {
      if (!activeLichessGame || activeLichessGame.status !== 'started' || activeLichessGame.clockInitialMs <= 0) {
        return;
      }
      // Lichess clock starts only once both sides have moved
      if (moves.length < 2) return;
    }
    const onlineHasClock =
      gameMode === 'lichess'
        ? Boolean(activeLichessGame && activeLichessGame.clockInitialMs > 0)
        : gameMode === 'online' && activeOnlineGame
          ? activeOnlineGame.baseMs > 0
          : currentTimeControl.id !== 'none';
    if (!onlineHasClock) return;
    if (gameResult) return;
    if (moves.length === 0) return;

    let lastTick = Math.round(performance.now());
    const interval = window.setInterval(() => {
      const now = Math.round(performance.now());
      // Cap delta per tick so mobile Safari tab sleep doesn't falsely drain clocks instantaneously
      const delta = Math.min(250, Math.max(0, now - lastTick));
      lastTick = now;

      setClocksMs((prev) => {
        const nextRemaining = Math.max(0, Math.round(prev[turn] - delta));
        if (gameMode === 'lichess') {
          // Lichess server authoritatively announces timeouts via stream
          return { ...prev, [turn]: nextRemaining };
        }
        if (nextRemaining === 0 && prev[turn] > 0) {
          const opponent: PlayerColor = turn === 'w' ? 'b' : 'w';
          const opponentCanWin = hasSufficientMaterialForTimeout(
            chessRef.current,
            opponent,
            variant
          );

          engineAbortRef.current?.abort();
          hintAbortRef.current?.abort();
          stockfishService.cancelPending();
          setIsEngineThinking(false);
          setIsFetchingHint(false);
          setPendingPromotion(null);
          setPremove(null);

          const room = activeOnlineGameRef.current;
          const uid = firebaseUser?.uid;
          const isParticipant = Boolean(room && uid && (room.whiteUid === uid || room.blackUid === uid));

          if (gameMode === 'online') {
            if (
              room?.status === 'active' &&
              isParticipant &&
              timeoutSubmittedForRoomRef.current !== room.id
            ) {
              timeoutSubmittedForRoomRef.current = room.id;
              const winnerName = opponent === 'w' ? 'White' : 'Black';
              const loserName = turn === 'w' ? 'White' : 'Black';
              void finishOnlineGame({
                gameId: room.id,
                winner: opponentCanWin ? opponent : 'draw',
                reason: 'timeout',
                headline: opponentCanWin
                  ? `${winnerName} wins on Time`
                  : 'Draw by Timeout vs Insufficient Material',
                detail: opponentCanWin
                  ? `${loserName}'s move timer expired.`
                  : 'Timer expired, but the opponent lacks mating material.',
                whiteClockMs: turn === 'w' ? 0 : Math.round(prev.w),
                blackClockMs: turn === 'b' ? 0 : Math.round(prev.b),
                loserColor: turn,
              })
                .then((finished) => {
                  if (finished) {
                    setActiveOnlineGame(finished);
                    if (finished.status === 'finished') {
                      setGameResult({
                        winner: finished.winner === 'w' || finished.winner === 'b' ? finished.winner : 'draw',
                        reason: 'timeout',
                        headline: finished.endHeadline || (opponentCanWin ? `${winnerName} wins on Time` : 'Draw by Timeout vs Insufficient Material'),
                        detail: finished.endDetail || (opponentCanWin ? `${loserName}'s move timer expired.` : 'Timer expired, but the opponent lacks mating material.'),
                      });
                      playChessSound(finished.winner === 'draw' ? 'draw' : 'gameover', soundEnabled);
                    }
                  }
                })
                .catch(() => {
                  // Allow retry / server resync if local clock drifted ahead of server
                  timeoutSubmittedForRoomRef.current = null;
                  void handleSyncOnlineRoomNow(true);
                });
            }
            return { ...prev, [turn]: nextRemaining };
          }

          if (opponentCanWin) {
            const winnerName = opponent === 'w' ? 'White' : 'Black';
            const loserName = turn === 'w' ? 'White' : 'Black';
            setGameResult({
              winner: opponent,
              reason: 'timeout',
              headline: `${winnerName} wins on Time`,
              detail: `${loserName}'s move timer expired.`,
            });
            playChessSound('gameover', soundEnabled);
          } else {
            setGameResult({
              winner: 'draw',
              reason: 'timeout',
              headline: 'Draw by Timeout vs Insufficient Material',
              detail: 'Timer expired, but the opponent lacks mating material.',
            });
            playChessSound('draw', soundEnabled);
          }
        }
        return { ...prev, [turn]: nextRemaining };
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [activeGame, activeLichessGame, activeOnlineGame, activeView, chessPlayPhase, currentTimeControl.id, firebaseUser?.uid, gameMode, gameResult, handleSyncOnlineRoomNow, moves.length, soundEnabled, turn, variant]);

  const startNewGame = useCallback(
    (overrides?: {
      mode?: GameMode;
      opponentKind?: OpponentKind;
      side?: SideChoice;
      level?: StockfishLevelNumber;
      botId?: BotId;
      timeControl?: TimeControlId;
      variant?: GameVariant;
      crazyhouseSetup?: CrazyhouseSetupMode;
    }) => {
      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      stockfishService.cancelPending();

      const nextMode = overrides?.mode ?? gameMode;
      const nextSide = overrides?.side ?? sideChoice;
      const nextTcId = overrides?.timeControl ?? timeControlId;
      const nextVariant = overrides?.variant ?? variant;
      const nextCrazyhouseSetup = overrides?.crazyhouseSetup ?? crazyhouseSetup;
      const nextTc = TIME_CONTROLS.find((t) => t.id === nextTcId) ?? TIME_CONTROLS[4];
      const resolvedHuman = nextMode === 'stockfish' ? resolveSideChoice(nextSide) : 'w';

      const { fen: generatedFen, note } = generateVariantStartFen(
        nextVariant,
        resolvedHuman,
        nextCrazyhouseSetup
      );

      if (nextMode !== 'online') {
        lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
        lastFlippedRoomIdRef.current = null;
        setActiveOnlineGame(null);
        setPendingInviteGame(null);
        setOnlineChatMessages([]);
        setUnreadChatCount(0);
      }
      if (nextMode !== 'lichess') {
        setActiveLichessGameId(null);
        setActiveLichessGame(null);
        setLichessChatMessages([]);
      }

      if (overrides?.mode !== undefined) setGameMode(overrides.mode);
      if (overrides?.opponentKind !== undefined) setOpponentKind(overrides.opponentKind);
      if (overrides?.side !== undefined) setSideChoice(overrides.side);
      if (overrides?.level !== undefined) setStockfishLevel(overrides.level);
      if (overrides?.botId !== undefined) setSelectedBotId(overrides.botId);
      if (overrides?.timeControl !== undefined) setTimeControlId(overrides.timeControl);
      if (overrides?.variant !== undefined) setVariant(overrides.variant);
      if (overrides?.crazyhouseSetup !== undefined) setCrazyhouseSetup(overrides.crazyhouseSetup);

      currentMatchIdRef.current = null;
      singleplayerSessionIdRef.current = null;
      isLoadedArchiveRef.current = false;

      const fresh = new Chess();
      fresh.load(generatedFen, { skipValidation: true });
      chessRef.current = fresh;
      setStartFen(generatedFen);
      setVariantNote(note ?? null);
      setHumanColor(resolvedHuman);
      setFlipped(nextMode === 'stockfish' ? resolvedHuman === 'b' : false);
      setFen(generatedFen);
      setMoves([]);
      setTurn(fresh.turn());
      setIsCheck(false);
      setGameResult(null);
      setLastMatchEloDelta(null);
      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setViewIndex(null);
      setIsEngineThinking(false);
      setEngineError(null);
      setPremove(null);
      setArrows([]);
      setHighlights([]);
      setIsPlanningMode(false);
      setPlanningMoves([]);
      setPlanningIndex(-1);
      setBoardToolMode('move');
      setLiveEval(null);
      setPendingRookSacCheck(null);
      setBrilliantEdit(null);
      stopBrilliantEditMusic();
      setCoachFeed([]);
      setIsCoachEvaluating(false);
      setIsCoachFetchingPlan(false);
      setCoachPlanArrow(null);
      setCoachPausedForBlunderPly(null);
      setBlunderBypassPly(null);
      lastReviewedCoachPlyRef.current = -1;
      setHintArrow(null);
      setHintDrop(null);
      setIsFetchingHint(false);
      setHintsUsed(0);
      setAnalysisResult(null);
      setIsAnalyzing(false);
      setAnalysisError(null);
      setAnalysisProgress({ completed: 0, total: 0 });
      setClocksMs({
        w: nextTc.baseSeconds * 1000,
        b: nextTc.baseSeconds * 1000,
      });
      setActiveView('play');
      setChessPlayPhase('playing');
    },
    [crazyhouseSetup, gameMode, sideChoice, timeControlId, variant]
  );

  const computeNextClocks = useCallback(
    (
      prev: { w: number; b: number },
      movedColor: PlayerColor,
      hasGameEnded: boolean
    ): { w: number; b: number } => {
      const safePrev = {
        w: Math.min(3600000, Math.max(0, Math.round(prev.w))),
        b: Math.min(3600000, Math.max(0, Math.round(prev.b))),
      };
      if (hasGameEnded) return safePrev;
      if (gameMode === 'lichess') return safePrev;
      if (gameMode === 'online' && activeOnlineGame) {
        if (activeOnlineGame.baseMs <= 0) return safePrev;
        if (activeOnlineGame.perMove) {
          return {
            ...safePrev,
            [movedColor]: Math.min(3600000, Math.max(0, Math.round(activeOnlineGame.baseMs))),
          };
        }
        if (activeOnlineGame.incrementMs > 0) {
          return {
            ...safePrev,
            [movedColor]: Math.min(
              3600000,
              Math.max(0, Math.round(safePrev[movedColor] + activeOnlineGame.incrementMs))
            ),
          };
        }
        return safePrev;
      }
      if (currentTimeControl.id === 'none') return safePrev;
      if (currentTimeControl.perMove) {
        return {
          ...safePrev,
          [movedColor]: currentTimeControl.baseSeconds * 1000,
        };
      }
      if (currentTimeControl.incrementSeconds > 0) {
        return {
          ...safePrev,
          [movedColor]: Math.round(safePrev[movedColor] + currentTimeControl.incrementSeconds * 1000),
        };
      }
      return safePrev;
    },
    [activeOnlineGame, currentTimeControl, gameMode]
  );

  const syncFromChess = useCallback(
    (
      newMoveRecord?: MoveRecord,
      overrideMoves?: MoveRecord[],
      overrideClocks?: { w: number; b: number }
    ) => {
      const chess = chessRef.current;
      const nextFen = chess.fen();
      const nextTurn = chess.turn();
      const nextCheck = safeIsCheck(chess);
      const nextMoves =
        overrideMoves ?? (newMoveRecord ? [...moves, newMoveRecord] : moves);
      const result = evaluateGameEnd(chess, variant, nextMoves, startFen, crazyhouseSetup);

      setFen(nextFen);
      setTurn(nextTurn);
      setIsCheck(nextCheck);
      setGameResult(result);
      setSelectedDropPiece(null);
      setViewIndex(null);
      setHintArrow(null);
      setHintDrop(null);
      setCoachPlanArrow(null);
      setArrows([]);
      setHighlights([]);

      if (newMoveRecord) {
        setMoves((prev) => [...prev, newMoveRecord]);
        setAnalysisResult(null);
        setAnalysisError(null);

        if (overrideClocks) {
          clocksMsRef.current = overrideClocks;
          setClocksMs(overrideClocks);
        } else if (currentTimeControl.id !== 'none' && !result) {
          setClocksMs((prev) => computeNextClocks(prev, newMoveRecord.color, Boolean(result)));
        }

        if (variant === 'bomb' && newMoveRecord.isCapture) {
          playChessSound('explosion', soundEnabled);
        } else if (result) {
          playChessSound(result.winner === 'draw' ? 'draw' : 'gameover', soundEnabled);
        } else if (newMoveRecord.isCheck) {
          playChessSound('check', soundEnabled);
        } else if (newMoveRecord.isPromotion) {
          playChessSound('promote', soundEnabled);
        } else if (newMoveRecord.isCastle) {
          playChessSound('castle', soundEnabled);
        } else if (newMoveRecord.isCapture) {
          playChessSound('capture', soundEnabled);
        } else {
          playChessSound('move', soundEnabled);
        }

        if (
          !(gameMode === 'stockfish' && opponentKind === 'coach') &&
          gameMode !== 'lichess' &&
          variant !== 'crazyhouse' &&
          variant !== 'bomb' &&
          variant !== 'fog-of-war'
        ) {
          const fenBefore =
            nextMoves.length >= 2 ? nextMoves[nextMoves.length - 2].fen : startFen;
          if (isTacticalSacrifice(fenBefore, newMoveRecord.lan)) {
            setPendingRookSacCheck({
              fenBefore,
              fenAfter: nextFen,
              lan: newMoveRecord.lan,
              san: newMoveRecord.san,
              color: newMoveRecord.color,
            });
          }
        }
      }

      if (gameMode === 'two-player' && autoFlipTwoPlayer && !result) {
        setFlipped(nextTurn === 'b');
      }
    },
    [
      autoFlipTwoPlayer,
      computeNextClocks,
      crazyhouseSetup,
      currentTimeControl.id,
      gameMode,
      moves,
      opponentKind,
      soundEnabled,
      startFen,
      variant,
    ]
  );

  const rollbackAndResyncOnlineRoom = useCallback(
    async (preMoveGame: OnlineChessGame, err: unknown) => {
      const msg =
        err instanceof Error ? err.message : 'Move failed to sync — restoring server board.';
      setOnlineError(msg);
      setOnlineSyncStatus('syncing');
      // Synchronously restore pre-move board so rejected move never lingers visually
      lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
      setActiveOnlineGame({ ...preMoveGame });
      try {
        const fresh = await fetchOnlineGameFromServer(preMoveGame.id);
        if (fresh) {
          lastAppliedOnlineBoardRef.current = { id: '', ply: -1, fen: '', status: '' };
          setActiveOnlineGame({ ...fresh });
        }
        setOnlineSyncStatus('synced');
      } catch {
        setOnlineSyncStatus('error');
      }
    },
    []
  );

  const executeMove = useCallback(
    (
      from: Square,
      to: Square,
      promotion?: PromotionPiece,
      silentOnIllegal = false
    ): boolean => {
      const chess = chessRef.current;
      if (gameMode === 'online') {
        if (!activeOnlineGame || activeOnlineGame.status !== 'active' || !firebaseUser) {
          return false;
        }
        if (isOnlineMoveSubmittingRef.current) {
          return false;
        }
        const myColor =
          activeOnlineGame.whiteUid === firebaseUser.uid
            ? 'w'
            : activeOnlineGame.blackUid === firebaseUser.uid
              ? 'b'
              : null;
        if (!myColor || chess.turn() !== myColor) {
          if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
          return false;
        }
      }
      if (gameMode === 'lichess') {
        if (
          !lichessAuth ||
          !activeLichessGame ||
          (activeLichessGame.status !== 'started' && activeLichessGame.status !== 'created') ||
          activeLichessGame.variantKey !== 'standard'
        ) {
          return false;
        }
        if (isLichessMoveSubmittingRef.current) {
          return false;
        }
        if (!lichessMyColor || chess.turn() !== lichessMyColor) {
          if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
          return false;
        }
      }
      try {
        let record: MoveRecord;
        if (variant === 'bomb') {
          const bombExec = executeBombMoveOnChess(chess, { from, to, promotion });
          if (!bombExec) {
            if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
            return false;
          }
          record = {
            ply: moves.length + 1,
            san: bombExec.san,
            lan: bombExec.move.lan,
            from: bombExec.move.from,
            to: bombExec.move.to,
            fen: chess.fen(),
            color: bombExec.move.color,
            isCheck: bombExec.isCheck,
            isCheckmate: bombExec.isCheckmate,
            isCapture: bombExec.move.isCapture(),
            isCastle:
              bombExec.move.isKingsideCastle() || bombExec.move.isQueensideCastle(),
            isPromotion: bombExec.move.isPromotion(),
          };
        } else {
          const legal = isVariantMoveLegal(chess, from, to, variant);
          if (legal.length === 0) {
            if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
            return false;
          }
          const move = chess.move({ from, to, promotion });
          record = {
            ply: moves.length + 1,
            san: move.san,
            lan: move.lan,
            from: move.from,
            to: move.to,
            fen: chess.fen(),
            color: move.color,
            isCheck: chess.isCheck(),
            isCheckmate: chess.isCheckmate(),
            isCapture: move.isCapture(),
            isCastle: move.isKingsideCastle() || move.isQueensideCastle(),
            isPromotion: move.isPromotion(),
          };
        }

        const nextMoves = [...moves, record];
        const res = evaluateGameEnd(chess, variant, nextMoves, startFen, crazyhouseSetup);
        const nextClocks = computeNextClocks(clocksMsRef.current, record.color, Boolean(res));
        syncFromChess(record, nextMoves, nextClocks);

        if (gameMode === 'online' && activeOnlineGame && firebaseUser) {
          const preMoveGame = activeOnlineGame;
          const nextTurn = chess.turn();
          isOnlineMoveSubmittingRef.current = true;
          setIsOnlineMoveSubmitting(true);
          setOnlineSyncStatus('syncing');
          setOnlineError(null);

          void submitOnlineMove({
            game: preMoveGame,
            callerUid: firebaseUser.uid,
            expectedPly: preMoveGame.ply,
            move: record,
            nextFen: chess.fen(),
            nextTurn,
            whiteClockMs: nextClocks.w,
            blackClockMs: nextClocks.b,
            result: res,
          })
            .then((committed) => {
              isOnlineMoveSubmittingRef.current = false;
              setIsOnlineMoveSubmitting(false);
              setOnlineSyncStatus('synced');
              lastAppliedOnlineBoardRef.current = {
                id: committed.id,
                ply: committed.ply,
                fen: committed.fen,
                status: committed.status,
              };
              setActiveOnlineGame(committed);
            })
            .catch((err) => {
              isOnlineMoveSubmittingRef.current = false;
              setIsOnlineMoveSubmitting(false);
              void rollbackAndResyncOnlineRoom(preMoveGame, err);
            });
        }

        if (gameMode === 'lichess' && activeLichessGame && lichessAuth) {
          const snapshotGame = activeLichessGame;
          isLichessMoveSubmittingRef.current = true;
          setIsLichessMoveSubmitting(true);
          setLichessError(null);

          void sendLichessMove(lichessAuth.token, snapshotGame.gameId, record.lan)
            .then(() => {
              isLichessMoveSubmittingRef.current = false;
              setIsLichessMoveSubmitting(false);
            })
            .catch((err) => {
              isLichessMoveSubmittingRef.current = false;
              setIsLichessMoveSubmitting(false);
              setLichessError(
                err instanceof Error ? err.message : 'Lichess rejected that move — restoring board.'
              );
              lastAppliedLichessRef.current = { id: '', moves: '', status: '' };
              setActiveLichessGame({ ...snapshotGame });
            });
        }

        return true;
      } catch {
        if (!silentOnIllegal) {
          playChessSound('illegal', soundEnabled);
        }
        return false;
      }
    },
    [
      activeLichessGame,
      activeOnlineGame,
      computeNextClocks,
      crazyhouseSetup,
      firebaseUser,
      gameMode,
      lichessAuth,
      lichessMyColor,
      moves,
      rollbackAndResyncOnlineRoom,
      soundEnabled,
      startFen,
      syncFromChess,
      variant,
    ]
  );

  const executeCrazyhouseDrop = useCallback(
    (piece: DroppablePiece, to: Square, silentOnIllegal = false): boolean => {
      if (variant !== 'crazyhouse') return false;
      const chess = chessRef.current;
      const active = chess.turn();
      if (gameMode === 'online') {
        if (!activeOnlineGame || activeOnlineGame.status !== 'active' || !firebaseUser) {
          return false;
        }
        if (isOnlineMoveSubmittingRef.current) return false;
        const myColor =
          activeOnlineGame.whiteUid === firebaseUser.uid
            ? 'w'
            : activeOnlineGame.blackUid === firebaseUser.uid
              ? 'b'
              : null;
        if (!myColor || active !== myColor) {
          if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
          return false;
        }
      }
      const chState = computeCrazyhouseState(startFen, moves, crazyhouseSetup);
      if ((chState[active]?.[piece] ?? 0) <= 0) {
        if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
        return false;
      }

      const opp: PlayerColor = active === 'w' ? 'b' : 'w';
      const dropped = executeCrazyhouseDropOnChess(chess, piece, to, chState[opp]);
      if (!dropped) {
        if (!silentOnIllegal) playChessSound('illegal', soundEnabled);
        return false;
      }

      const record: MoveRecord = {
        ply: moves.length + 1,
        san: dropped.san,
        lan: dropped.lan,
        from: to,
        to,
        fen: dropped.fen,
        color: dropped.color,
        isCheck: dropped.isCheck,
        isCheckmate: dropped.isCheckmate,
        isCapture: false,
        isCastle: false,
        isPromotion: false,
      };

      const nextMoves = [...moves, record];
      const res = evaluateGameEnd(chess, variant, nextMoves, startFen, crazyhouseSetup);
      const nextClocks = computeNextClocks(clocksMsRef.current, record.color, Boolean(res));
      syncFromChess(record, nextMoves, nextClocks);

      if (gameMode === 'online' && activeOnlineGame && firebaseUser) {
        const preMoveGame = activeOnlineGame;
        const nextTurn = chess.turn();
        isOnlineMoveSubmittingRef.current = true;
        setIsOnlineMoveSubmitting(true);
        setOnlineSyncStatus('syncing');
        setOnlineError(null);

        void submitOnlineMove({
          game: preMoveGame,
          callerUid: firebaseUser.uid,
          expectedPly: preMoveGame.ply,
          move: record,
          nextFen: chess.fen(),
          nextTurn,
          whiteClockMs: nextClocks.w,
          blackClockMs: nextClocks.b,
          result: res,
        })
          .then((committed) => {
            isOnlineMoveSubmittingRef.current = false;
            setIsOnlineMoveSubmitting(false);
            setOnlineSyncStatus('synced');
            lastAppliedOnlineBoardRef.current = {
              id: committed.id,
              ply: committed.ply,
              fen: committed.fen,
              status: committed.status,
            };
            setActiveOnlineGame(committed);
          })
          .catch((err) => {
            isOnlineMoveSubmittingRef.current = false;
            setIsOnlineMoveSubmitting(false);
            void rollbackAndResyncOnlineRoom(preMoveGame, err);
          });
      }

      return true;
    },
    [
      activeOnlineGame,
      computeNextClocks,
      crazyhouseSetup,
      firebaseUser,
      gameMode,
      moves,
      rollbackAndResyncOnlineRoom,
      soundEnabled,
      startFen,
      syncFromChess,
      variant,
    ]
  );

  const executeMoveRef = useRef(executeMove);
  executeMoveRef.current = executeMove;
  const executeCrazyhouseDropRef = useRef(executeCrazyhouseDrop);
  executeCrazyhouseDropRef.current = executeCrazyhouseDrop;

  const handleSubmitSanMove = useCallback(
    (sanText: string): boolean => {
      if (gameResult || viewIndex !== null || isAnalyzing) return false;
      if (gameMode === 'stockfish' && turn !== humanColor) return false;
      if (gameMode === 'online') {
        if (
          !activeOnlineGame ||
          activeOnlineGame.status !== 'active' ||
          isOnlineMoveSubmittingRef.current ||
          turn !== humanColor
        ) {
          return false;
        }
      }
      if (gameMode === 'lichess') {
        if (
          !activeLichessGame ||
          (activeLichessGame.status !== 'started' && activeLichessGame.status !== 'created') ||
          activeLichessGame.variantKey !== 'standard' ||
          isLichessMoveSubmittingRef.current ||
          turn !== humanColor
        ) {
          return false;
        }
      }

      const trimmed = sanText.trim();
      if (!trimmed) return false;

      if (variant === 'crazyhouse') {
        const parsedDrop = parseCrazyhouseDropNotation(trimmed);
        if (parsedDrop) {
          return executeCrazyhouseDrop(parsedDrop.piece, parsedDrop.to);
        }
      }

      const chess = chessRef.current;

      if (variant === 'bomb') {
        const clean = trimmed.replace(/[+#!?]+$/g, '');
        const lower = trimmed.toLowerCase();
        const legal = getBombLegalMoves(chess);
        const match = legal.find(
          (m) =>
            m.san === trimmed ||
            m.san.replace(/[+#!?]+$/g, '') === clean ||
            m.lan === lower
        );
        if (!match) {
          playChessSound('illegal', soundEnabled);
          return false;
        }
        return executeMove(
          match.from,
          match.to,
          match.promotion as PromotionPiece | undefined
        );
      }

      try {
        const probe = new Chess();
        probe.load(chess.fen(), { skipValidation: true });
        const move = probe.move(trimmed);
        if (variant === 'racing-kings' && probe.isCheck()) {
          playChessSound('illegal', soundEnabled);
          return false;
        }
        return executeMove(
          move.from,
          move.to,
          move.promotion as PromotionPiece | undefined
        );
      } catch {
        playChessSound('illegal', soundEnabled);
        return false;
      }
    },
    [
      activeOnlineGame,
      executeCrazyhouseDrop,
      executeMove,
      gameMode,
      gameResult,
      humanColor,
      isAnalyzing,
      soundEnabled,
      turn,
      variant,
      viewIndex,
    ]
  );

  const planningCurrentFen = useMemo(() => {
    if (!isPlanningMode) return fen;
    if (planningIndex < 0) return planningAnchorFen;
    return planningMoves[planningIndex]?.fen ?? planningAnchorFen;
  }, [fen, isPlanningMode, planningAnchorFen, planningIndex, planningMoves]);

  const executePlanningMove = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      const planChess = new Chess();
      try {
        planChess.load(planningCurrentFen, { skipValidation: true });
      } catch {
        playChessSound('illegal', soundEnabled);
        return;
      }

      const matching = isVariantMoveLegal(planChess, from, to, variant);
      const targetMove = promotion
        ? matching.find((m) => m.promotion === promotion) ?? matching[0]
        : matching[0];
      if (!targetMove) {
        playChessSound('illegal', soundEnabled);
        return;
      }

      let executed: ReturnType<Chess['move']>;
      try {
        executed = planChess.move({
          from,
          to,
          promotion: targetMove.promotion ? (promotion ?? 'q') : undefined,
        });
      } catch {
        playChessSound('illegal', soundEnabled);
        return;
      }

      const nextBranch = planningMoves.slice(0, planningIndex + 1);
      const nextRec: MoveRecord = {
        ply: nextBranch.length + 1,
        san: executed.san,
        lan: executed.lan,
        from: executed.from,
        to: executed.to,
        fen: planChess.fen(),
        color: executed.color,
        isCheck: safeIsCheck(planChess),
        isCheckmate: planChess.isCheckmate(),
        isCapture: executed.isCapture(),
        isCastle: executed.isKingsideCastle() || executed.isQueensideCastle(),
        isPromotion: executed.isPromotion(),
      };
      const updated = [...nextBranch, nextRec];
      setPlanningMoves(updated);
      setPlanningIndex(updated.length - 1);

      if (nextRec.isCheck) playChessSound('check', soundEnabled);
      else if (nextRec.isPromotion) playChessSound('promote', soundEnabled);
      else if (nextRec.isCastle) playChessSound('castle', soundEnabled);
      else if (nextRec.isCapture) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      if (
        variant !== 'crazyhouse' &&
        variant !== 'bomb' &&
        variant !== 'fog-of-war' &&
        isTacticalSacrifice(planningCurrentFen, nextRec.lan)
      ) {
        setPendingRookSacCheck({
          fenBefore: planningCurrentFen,
          fenAfter: nextRec.fen,
          lan: nextRec.lan,
          san: nextRec.san,
          color: nextRec.color,
        });
      }
    },
    [planningCurrentFen, planningIndex, planningMoves, soundEnabled, variant]
  );

  const handleAttemptMove = useCallback(
    (from: Square, to: Square) => {
      if (isPlanningMode) {
        const planChess = new Chess();
        try {
          planChess.load(planningCurrentFen, { skipValidation: true });
        } catch {
          playChessSound('illegal', soundEnabled);
          return;
        }
        const matchingMoves = isVariantMoveLegal(planChess, from, to, variant);
        if (matchingMoves.length === 0) {
          playChessSound('illegal', soundEnabled);
          return;
        }
        const needsPromotion = matchingMoves.some((m) => Boolean(m.promotion));
        if (needsPromotion) {
          setPendingPromotion({ from, to, color: planChess.turn() });
          return;
        }
        executePlanningMove(from, to);
        return;
      }

      if (gameResult || viewIndex !== null || isAnalyzing) return;
      if (gameMode === 'stockfish' && turn !== humanColor) return;

      const chess = chessRef.current;
      const matchingMoves = isVariantMoveLegal(chess, from, to, variant);

      if (matchingMoves.length === 0) {
        playChessSound('illegal', soundEnabled);
        return;
      }

      const needsPromotion = matchingMoves.some((m) => Boolean(m.promotion));
      if (needsPromotion) {
        setPendingPromotion({ from, to, color: turn });
        return;
      }

      executeMove(from, to);
    },
    [
      executeMove,
      executePlanningMove,
      gameMode,
      gameResult,
      humanColor,
      isAnalyzing,
      isPlanningMode,
      planningCurrentFen,
      soundEnabled,
      turn,
      variant,
      viewIndex,
    ]
  );

  const handleSelectPromotion = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return;
      const { from, to } = pendingPromotion;
      setPendingPromotion(null);
      if (isPlanningMode) {
        executePlanningMove(from, to, piece);
        return;
      }
      executeMove(from, to, piece);
    },
    [executeMove, executePlanningMove, isPlanningMode, pendingPromotion]
  );

  const handleCancelPromotion = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  // Trigger Stockfish engine, selected Bot, or sequential Live Coach turn when it is the AI's turn
  useEffect(() => {
    if (activeGame !== 'chess' || activeView !== 'play' || chessPlayPhase !== 'playing') return;
    if (isPlanningMode) return;
    if (gameMode !== 'stockfish') return;
    if (gameResult) return;
    if (isAnalyzing) return;
    if (turn === humanColor) return;

    const controller = new AbortController();
    engineAbortRef.current = controller;
    setIsEngineThinking(true);
    setEngineError(null);

    const lanHistory = moves.map((m) => m.lan);
    const startTime = performance.now();

    // Opening Coach scripted opponent reply while still in book
    const coachStep =
      activeCoachLine &&
      coachAutoReply &&
      variant === 'standard' &&
      !isCoachDeviated &&
      moves.length < activeCoachLine.steps.length
        ? activeCoachLine.steps[moves.length]
        : null;

    if (coachStep && coachStep.lan.length >= 4 && opponentKind !== 'coach') {
      const timer = window.setTimeout(() => {
        if (controller.signal.aborted) return;
        setIsEngineThinking(false);
        executeMoveRef.current(
          coachStep.lan.slice(0, 2) as Square,
          coachStep.lan.slice(2, 4) as Square
        );
      }, 280);
      return () => {
        window.clearTimeout(timer);
        controller.abort();
        setIsEngineThinking(false);
      };
    }

    if (opponentKind === 'coach') {
      let cancelled = false;
      const runCoachTurn = async () => {
        try {
          const lastHumanMove = moves.length > 0 ? moves[moves.length - 1] : null;
          if (
            lastHumanMove &&
            lastHumanMove.color === humanColor &&
            lastReviewedCoachPlyRef.current < lastHumanMove.ply &&
            variant !== 'crazyhouse' &&
            variant !== 'bomb' &&
            variant !== 'fog-of-war'
          ) {
            setIsCoachEvaluating(true);
            const fenBeforeHuman =
              moves.length >= 2 ? moves[moves.length - 2].fen : startFen;
            const fenAfterHuman = lastHumanMove.fen;

            const cachedBefore = liveEvalCacheRef.current.get(fenBeforeHuman);
            const evalBefore =
              cachedBefore ??
              (await stockfishService.evaluatePosition(
                [],
                lastHumanMove.color,
                120,
                controller.signal,
                fenBeforeHuman,
                11
              ));
            if (cancelled || controller.signal.aborted) return;
            liveEvalCacheRef.current.set(fenBeforeHuman, evalBefore);

            const cachedAfter = liveEvalCacheRef.current.get(fenAfterHuman);
            const evalAfter =
              cachedAfter ??
              (await stockfishService.evaluatePosition(
                [],
                turn,
                120,
                controller.signal,
                fenAfterHuman,
                11
              ));
            if (cancelled || controller.signal.aborted) return;
            liveEvalCacheRef.current.set(fenAfterHuman, evalAfter);

            if (
              checkMoveIsBrilliant({
                fenBefore: fenBeforeHuman,
                playedLan: lastHumanMove.lan,
                evalBefore,
                evalAfter,
                color: lastHumanMove.color,
              })
            ) {
              const rookSac = isRookSacrifice(fenBeforeHuman, lastHumanMove.lan);
              let landedPiece: { type: PieceSymbol; color: PlayerColor } | undefined;
              try {
                const afterBoard = new Chess();
                afterBoard.load(fenAfterHuman, { skipValidation: true });
                landedPiece = afterBoard.get(lastHumanMove.to as Square);
              } catch {
                // Ignore FEN parse fallback
              }
              playChessSound(rookSac ? 'rookSacrifice' : 'brilliantEdit', soundEnabled);
              triggerBrilliantEdit({
                square: lastHumanMove.to as Square,
                from: lastHumanMove.from as Square,
                san: lastHumanMove.san,
                isRookSac: rookSac,
                pieceType: landedPiece?.type,
                pieceColor: landedPiece?.color ?? lastHumanMove.color,
                fenBefore: fenBeforeHuman,
                fenAfter: fenAfterHuman,
              });
            }

            const isOpeningBook = Boolean(openingInfo && lastHumanMove.ply <= 12);
            const reviewComment = buildHumanMoveCoachComment({
              coach: currentCoach,
              fenBefore: fenBeforeHuman,
              fenAfter: fenAfterHuman,
              moveRecord: lastHumanMove,
              movesHistory: moves,
              evalBefore,
              evalAfter,
              openingName: openingInfo?.name,
              isOpeningBookMove: isOpeningBook,
            });
            lastReviewedCoachPlyRef.current = lastHumanMove.ply;
            setCoachFeed((prev) => [
              ...prev.filter((c) => !(c.speaker === 'coach-review' && c.ply === lastHumanMove.ply)),
              reviewComment,
            ]);
            setIsCoachEvaluating(false);

            if (
              coachWarnOnBlunder &&
              reviewComment.classification === 'blunder' &&
              blunderBypassPly !== lastHumanMove.ply
            ) {
              setCoachPausedForBlunderPly(lastHumanMove.ply);
              setIsEngineThinking(false);
              return;
            }
          }

          setCoachPausedForBlunderPly(null);

          const best = await getVariantEngineMove(
            variant,
            fen,
            lanHistory,
            currentCoachLevelConfig,
            moves,
            controller.signal,
            startFen,
            crazyhouseSetup
          );
          const elapsed = performance.now() - startTime;
          if (elapsed < 340) {
            await new Promise((r) => setTimeout(r, 340 - elapsed));
          }
          if (cancelled || controller.signal.aborted) return;

          setIsEngineThinking(false);
          const fenBeforeReply = fen;
          const plyBeforeReply = moves.length;

          if (best.dropPiece) {
            const dropped = executeCrazyhouseDropRef.current(best.dropPiece, best.to as Square);
            if (!dropped) {
              const fallback = getVariantLegalMoves(chessRef.current, variant)[0];
              if (fallback) {
                executeMoveRef.current(
                  fallback.from,
                  fallback.to,
                  fallback.promotion as PromotionPiece | undefined
                );
              }
            }
          } else {
            let moved = executeMoveRef.current(
              best.from as Square,
              best.to as Square,
              best.promotion
            );
            if (!moved) {
              const fallback = getVariantLegalMoves(chessRef.current, variant)[0];
              if (fallback) {
                moved = executeMoveRef.current(
                  fallback.from,
                  fallback.to,
                  fallback.promotion as PromotionPiece | undefined
                );
              }
            }
            if (moved && variant !== 'crazyhouse' && variant !== 'bomb') {
              const afterChess = chessRef.current;
              const lastPlayed = afterChess.history({ verbose: true }).at(-1);
              if (lastPlayed) {
                const replyRec: MoveRecord = {
                  ply: plyBeforeReply + 1,
                  san: lastPlayed.san,
                  lan: lastPlayed.lan,
                  from: lastPlayed.from,
                  to: lastPlayed.to,
                  fen: afterChess.fen(),
                  color: lastPlayed.color,
                  isCheck: safeIsCheck(afterChess),
                  isCheckmate: afterChess.isCheckmate(),
                  isCapture: lastPlayed.isCapture(),
                  isCastle:
                    lastPlayed.isKingsideCastle() || lastPlayed.isQueensideCastle(),
                  isPromotion: lastPlayed.isPromotion(),
                };
                const replyComment = buildCoachReplyComment({
                  coach: currentCoach,
                  fenBefore: fenBeforeReply,
                  fenAfter: afterChess.fen(),
                  moveRecord: replyRec,
                  humanColor,
                });
                if (replyComment) {
                  setCoachFeed((prev) => [...prev, replyComment]);
                }
              }
            }
          }
        } catch (err) {
          if (cancelled || controller.signal.aborted) return;
          setIsCoachEvaluating(false);
          setIsEngineThinking(false);
          const msg = err instanceof Error ? err.message : 'Coach failed to respond.';
          if (msg !== 'Search cancelled') {
            setEngineError(msg);
          }
        }
      };

      void runCoachTurn();
      return () => {
        cancelled = true;
        controller.abort();
        stockfishService.cancelPending();
        setIsCoachEvaluating(false);
        setIsEngineThinking(false);
      };
    }

    const movePromise =
      opponentKind === 'bot'
        ? getBotMove(
            fen,
            lanHistory,
            currentBot,
            controller.signal,
            startFen,
            variant,
            moves,
            crazyhouseSetup
          )
        : getVariantEngineMove(
            variant,
            fen,
            lanHistory,
            currentLevelConfig,
            moves,
            controller.signal,
            startFen,
            crazyhouseSetup
          ).then(async (best) => {
            const elapsed = performance.now() - startTime;
            if (elapsed < 320) {
              await new Promise((r) => setTimeout(r, 320 - elapsed));
            }
            return best;
          });

    movePromise
      .then((best) => {
        if (controller.signal.aborted) return;
        setIsEngineThinking(false);
        if (best.dropPiece) {
          const dropped = executeCrazyhouseDropRef.current(best.dropPiece, best.to as Square);
          if (!dropped) {
            const fallback = getVariantLegalMoves(chessRef.current, variant)[0];
            if (fallback) {
              executeMoveRef.current(
                fallback.from,
                fallback.to,
                fallback.promotion as PromotionPiece | undefined
              );
            }
          }
        } else {
          const moved = executeMoveRef.current(
            best.from as Square,
            best.to as Square,
            best.promotion
          );
          if (!moved) {
            const fallback = getVariantLegalMoves(chessRef.current, variant)[0];
            if (fallback) {
              executeMoveRef.current(
                fallback.from,
                fallback.to,
                fallback.promotion as PromotionPiece | undefined
              );
            }
          }
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setIsEngineThinking(false);
        const msg = err instanceof Error ? err.message : 'Engine failed to respond.';
        if (msg !== 'Search cancelled') {
          setEngineError(msg);
        }
      });

    return () => {
      controller.abort();
      stockfishService.cancelPending();
      setIsEngineThinking(false);
    };
  }, [
    activeCoachLine,
    activeGame,
    activeView,
    blunderBypassPly,
    chessPlayPhase,
    coachAutoReply,
    coachWarnOnBlunder,
    crazyhouseSetup,
    currentBot,
    currentCoach,
    currentCoachLevelConfig,
    currentLevelConfig,
    fen,
    gameMode,
    gameResult,
    humanColor,
    isAnalyzing,
    isCoachDeviated,
    isPlanningMode,
    moves,
    openingInfo,
    opponentKind,
    retryEngineTurnNonce,
    soundEnabled,
    startFen,
    turn,
    variant,
  ]);

  const canInteractWithBoard =
    activeGame === 'chess' &&
    activeView === 'play' &&
    chessPlayPhase === 'playing' &&
    !isAnalyzing &&
    (isPlanningMode ||
      (viewIndex === null &&
        !gameResult &&
        (gameMode === 'two-player' ||
          (turn === humanColor &&
            (gameMode !== 'online' ||
              (activeOnlineGame?.status === 'active' && !isOnlineMoveSubmitting)) &&
            (gameMode !== 'lichess' ||
              ((activeLichessGame?.status === 'started' ||
                activeLichessGame?.status === 'created') &&
                activeLichessGame?.variantKey === 'standard' &&
                !isLichessMoveSubmitting))))));

  // Execute queued premove as soon as human's turn returns
  useEffect(() => {
    if (!canInteractWithBoard || !premove || isPlanningMode) return;
    const queued = premove;
    setPremove(null);

    const chess = chessRef.current;
    const matching = isVariantMoveLegal(chess, queued.from, queued.to, variant);
    if (matching.length === 0) return;

    const needsPromo = matching.some((m) => Boolean(m.promotion));
    const promo = queued.promotion ?? (needsPromo ? 'q' : undefined);
    executeMove(queued.from, queued.to, promo, true);
  }, [canInteractWithBoard, executeMove, premove, variant]);

  const runMatchAnalysis = useCallback(
    (
      targetMoves: MoveRecord[],
      targetStartFen: string,
      targetBookPlies: number,
      targetMatchId: string | null
    ) => {
      if (targetMoves.length === 0) return;

      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      stockfishService.cancelPending();
      setIsEngineThinking(false);
      setIsFetchingHint(false);

      const controller = new AbortController();
      analysisAbortRef.current = controller;
      setIsAnalyzing(true);
      setAnalysisError(null);
      setAnalysisProgress({ completed: 0, total: targetMoves.length + 1 });
      setSidebarTab('analysis');

      stockfishService
        .analyzeMatch(
          [...targetMoves],
          (completed, total) => {
            if (!controller.signal.aborted) {
              setAnalysisProgress({ completed, total });
            }
          },
          controller.signal,
          {
            startFen: targetStartFen,
            bookPlies: targetBookPlies,
          }
        )
        .then((res) => {
          if (controller.signal.aborted) return;
          setAnalysisResult(res);
          setIsAnalyzing(false);

          if (targetMatchId) {
            const brilliantCount = res.white.brilliant + res.black.brilliant;
            const updated = updateMatchAnalysisInHistory(
              targetMatchId,
              res.white.accuracy,
              res.black.accuracy,
              brilliantCount
            );
            setSavedMatches(updated);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setIsAnalyzing(false);
          setAnalysisError(
            err instanceof Error ? err.message : 'Unable to analyze match.'
          );
        });
    },
    []
  );

  const handleStartAnalysis = useCallback(() => {
    if (
      moves.length === 0 ||
      isAnalyzing ||
      variant === 'crazyhouse' ||
      variant === 'bomb' ||
      (gameMode === 'lichess' && !gameResult)
    ) {
      return;
    }
    const bookPlies = startFen === INITIAL_FEN ? (openingInfo?.matchedPlies ?? 0) : 0;
    runMatchAnalysis(moves, startFen, bookPlies, currentMatchIdRef.current);
  }, [gameMode, gameResult, isAnalyzing, moves, openingInfo?.matchedPlies, runMatchAnalysis, startFen, variant]);

  const handleCancelAnalysis = useCallback(() => {
    analysisAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsAnalyzing(false);
  }, []);

  const handleRequestHint = useCallback(() => {
    if (!canInteractWithBoard || isFetchingHint) return;
    if (gameMode === 'stockfish' && hintsUsed >= MAX_ENGINE_HINTS) return;

    hintAbortRef.current?.abort();
    const controller = new AbortController();
    hintAbortRef.current = controller;
    setIsFetchingHint(true);

    const lanHistory = moves.map((m) => m.lan);
    getVariantHintMove(
      variant,
      fen,
      lanHistory,
      moves,
      startFen,
      controller.signal,
      crazyhouseSetup
    )
      .then((best) => {
        if (controller.signal.aborted) return;
        if (best.dropPiece) {
          setHintDrop({ piece: best.dropPiece, to: best.to as Square });
          setHintArrow(null);
          setSelectedDropPiece(best.dropPiece);
        } else {
          setHintArrow({ from: best.from, to: best.to });
          setHintDrop(null);
        }
        setHintsUsed((c) => c + 1);
        setIsFetchingHint(false);
        playChessSound('select', soundEnabled);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsFetchingHint(false);
        }
      });
  }, [
    canInteractWithBoard,
    crazyhouseSetup,
    fen,
    gameMode,
    hintsUsed,
    isFetchingHint,
    moves,
    soundEnabled,
    startFen,
    variant,
  ]);

  const handleUndo = useCallback(() => {
    if (gameMode === 'online' || gameMode === 'lichess') {
      if (gameMode === 'online' && activeOnlineGameRef.current?.status === 'active' && firebaseUser) {
        recordChessBugAbuseAttempt({
          code: 'online-undo-attempt',
          reportedUid: firebaseUser.uid,
          reportedName: onlineNicknameRef.current,
          gameId: activeOnlineGameRef.current.id,
          detail: 'Attempted to undo moves during an active online match.',
        });
      }
      return;
    }
    if (moves.length === 0 || gameResult) return;

    engineAbortRef.current?.abort();
    analysisAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setIsAnalyzing(false);
    setAnalysisResult(null);
    setPendingPromotion(null);
    setSelectedDropPiece(null);
    setPremove(null);
    setHintArrow(null);
    setHintDrop(null);

    if (variant === 'crazyhouse' || variant === 'bomb') {
      const popCount =
        gameMode === 'two-player'
          ? 1
          : turn !== humanColor
            ? 1
            : moves.length >= 2
              ? 2
              : 0;
      if (popCount <= 0) return;
      const nextMoves = moves.slice(0, moves.length - popCount);
      chessRef.current =
        variant === 'crazyhouse'
          ? replayCrazyhouseChess(startFen, nextMoves)
          : replayBombChess(startFen, nextMoves);
      setMoves(nextMoves);
      syncFromChess(undefined, nextMoves);
      playChessSound('move', soundEnabled);
      return;
    }

    const chess = chessRef.current;

    if (gameMode === 'two-player') {
      const undone = chess.undo();
      if (!undone) return;
      const nextMoves = moves.slice(0, -1);
      setMoves(nextMoves);
      syncFromChess(undefined, nextMoves);
      playChessSound('move', soundEnabled);
      return;
    }

    let popCount = 0;
    if (turn !== humanColor) {
      if (chess.undo()) popCount += 1;
    } else {
      if (moves.length >= 2) {
        if (chess.undo()) popCount += 1;
        if (chess.undo()) popCount += 1;
      } else if (humanColor === 'b' && moves.length === 1) {
        return;
      }
    }

    if (popCount > 0) {
      const nextMoves = moves.slice(0, moves.length - popCount);
      setMoves(nextMoves);
      if (opponentKind === 'coach') {
        setCoachFeed((prev) => prev.filter((c) => c.ply <= nextMoves.length));
        setCoachPausedForBlunderPly(null);
        setBlunderBypassPly(null);
        setCoachPlanArrow(null);
        lastReviewedCoachPlyRef.current = nextMoves.length;
      }
      syncFromChess(undefined, nextMoves);
      playChessSound('move', soundEnabled);
    }
  }, [firebaseUser, gameMode, gameResult, humanColor, moves, opponentKind, soundEnabled, startFen, syncFromChess, turn, variant]);

  const handleAskCoachPlan = useCallback(async () => {
    if (gameMode !== 'stockfish' || opponentKind !== 'coach' || gameResult || isCoachFetchingPlan) {
      return;
    }
    setIsCoachFetchingPlan(true);
    try {
      coachPlanAbortRef.current?.abort();
      const controller = new AbortController();
      coachPlanAbortRef.current = controller;
      const cached = liveEvalCacheRef.current.get(fen);
      const evalResult =
        cached ??
        (await stockfishService.evaluatePosition(
          [],
          turn,
          140,
          controller.signal,
          fen,
          12
        ));
      if (controller.signal.aborted) return;
      liveEvalCacheRef.current.set(fen, evalResult);
      const tip = buildCoachPositionPlanTip({
        coach: currentCoach,
        fen,
        humanColor,
        evalResult,
        movesCount: moves.length,
      });
      setCoachFeed((prev) => [...prev, tip]);
      if (tip.bestLan && tip.bestLan.length >= 4) {
        setCoachPlanArrow({
          from: tip.bestLan.slice(0, 2),
          to: tip.bestLan.slice(2, 4),
        });
      }
    } catch {
      // Ignore canceled plan lookups
    } finally {
      setIsCoachFetchingPlan(false);
    }
  }, [currentCoach, fen, gameMode, gameResult, humanColor, isCoachFetchingPlan, moves.length, opponentKind, turn]);

  const handleRetryCoachMove = useCallback(
    (plyBeforeZeroBased: number) => {
      if (variant === 'crazyhouse' || variant === 'bomb') return;
      engineAbortRef.current?.abort();
      stockfishService.cancelPending();

      const safeCount = Math.max(0, Math.min(plyBeforeZeroBased, moves.length));
      const truncatedMoves = moves.slice(0, safeCount);
      const replay = new Chess(startFen || INITIAL_FEN);
      for (const m of truncatedMoves) {
        try {
          replay.move(m.lan);
        } catch {
          try {
            replay.move(m.san);
          } catch {
            break;
          }
        }
      }

      chessRef.current = replay;
      setMoves(truncatedMoves);
      setGameResult(null);
      setIsEngineThinking(false);
      setIsCoachEvaluating(false);
      setCoachPausedForBlunderPly(null);
      setBlunderBypassPly(null);
      setCoachPlanArrow(null);
      setCoachFeed((prev) => prev.filter((c) => c.ply <= safeCount));
      lastReviewedCoachPlyRef.current = safeCount;
      syncFromChess(undefined, truncatedMoves);
      playChessSound('select', soundEnabled);
    },
    [moves, soundEnabled, startFen, syncFromChess, variant]
  );

  const handleResign = useCallback(() => {
    if (gameResult) return;
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setPendingPromotion(null);
    setSelectedDropPiece(null);
    setPremove(null);

    if (gameMode === 'online') {
      const room = activeOnlineGameRef.current ?? activeOnlineGame;
      if (!room || room.status !== 'active') return;
      const myColor = firebaseUser
        ? room.whiteUid === firebaseUser.uid
          ? 'w'
          : room.blackUid === firebaseUser.uid
            ? 'b'
            : null
        : null;
      if (!myColor) {
        setOnlineError('Only match participants can resign.');
        return;
      }
      const losingSide: PlayerColor = myColor;
      const winner: PlayerColor = losingSide === 'w' ? 'b' : 'w';
      const winnerName = winner === 'w' ? 'White' : 'Black';
      const loserName = losingSide === 'w' ? 'White' : 'Black';

      void finishOnlineGame({
        gameId: room.id,
        winner,
        reason: 'resignation',
        headline: `${winnerName} wins by Resignation`,
        detail: `${loserName} resigned the game.`,
        whiteClockMs: Math.round(clocksMsRef.current.w),
        blackClockMs: Math.round(clocksMsRef.current.b),
      })
        .then((finished) => {
          if (finished) setActiveOnlineGame(finished);
          playChessSound('gameover', soundEnabled);
        })
        .catch((err) => {
          setOnlineError(err instanceof Error ? err.message : 'Resign failed to sync.');
        });
      return;
    }

    if (gameMode === 'lichess') {
      const lGame = activeLichessGameRef.current ?? activeLichessGame;
      if (!lGame || !lichessAuth?.token) return;
      if (lGame.status !== 'started' && lGame.status !== 'created') return;
      const actionPromise =
        moves.length < 2
          ? abortLichessGame(lichessAuth.token, lGame.gameId)
          : resignLichessGame(lichessAuth.token, lGame.gameId);
      void actionPromise
        .then(() => {
          playChessSound('gameover', soundEnabled);
        })
        .catch((err) => {
          setLichessError(err instanceof Error ? err.message : 'Unable to send resign/abort to Lichess.');
        });
      return;
    }

    const losingSide: PlayerColor = gameMode === 'stockfish' ? humanColor : turn;
    const winner: PlayerColor = losingSide === 'w' ? 'b' : 'w';
    const winnerName = winner === 'w' ? 'White' : 'Black';
    const loserName = losingSide === 'w' ? 'White' : 'Black';

    setGameResult({
      winner,
      reason: 'resignation',
      headline: `${winnerName} wins by Resignation`,
      detail: `${loserName} resigned the game.`,
    });
    playChessSound('gameover', soundEnabled);
  }, [activeLichessGame, activeOnlineGame, firebaseUser, gameMode, gameResult, humanColor, lichessAuth?.token, moves.length, soundEnabled, turn]);

  const handleMutualDraw = useCallback(() => {
    if (gameResult || gameMode !== 'two-player') return;
    setPendingPromotion(null);
    setSelectedDropPiece(null);
    setPremove(null);
    setGameResult({
      winner: 'draw',
      reason: 'agreement',
      headline: 'Draw by Agreement',
      detail: 'Both players agreed to a draw.',
    });
    playChessSound('draw', soundEnabled);
  }, [gameMode, gameResult, soundEnabled]);

  const handleSelectHistoryPly = useCallback(
    (plyIndex: number | null) => {
      setViewIndex(plyIndex);
      setHintArrow(null);
      setHintDrop(null);
      setSelectedDropPiece(null);
      const targetIdx = plyIndex === null ? moves.length - 1 : plyIndex;
      const move = targetIdx >= 0 ? moves[targetIdx] : undefined;
      if (move) {
        const fenBefore =
          targetIdx === 0 ? startFen : moves[targetIdx - 1]?.fen ?? startFen;
        const analyzedMove = analysisResult?.moves[targetIdx];
        if (analyzedMove?.classification === 'brilliant') {
          const rookSac = isRookSacrifice(fenBefore, move.lan);
          let landedPiece: { type: PieceSymbol; color: PlayerColor } | undefined;
          try {
            const afterBoard = new Chess();
            afterBoard.load(move.fen, { skipValidation: true });
            landedPiece = afterBoard.get(move.to as Square);
          } catch {
            // Ignore
          }
          playChessSound(rookSac ? 'rookSacrifice' : 'brilliantEdit', soundEnabled);
          triggerBrilliantEdit({
            square: move.to as Square,
            from: move.from as Square,
            san: move.san,
            isRookSac: rookSac,
            pieceType: landedPiece?.type,
            pieceColor: landedPiece?.color ?? move.color,
            fenBefore,
            fenAfter: move.fen,
          });
        }
        if (variant === 'bomb' && move.isCapture) playChessSound('explosion', soundEnabled);
        else if (move.isCheck) playChessSound('check', soundEnabled);
        else if (move.isCastle) playChessSound('castle', soundEnabled);
        else if (move.isCapture) playChessSound('capture', soundEnabled);
        else playChessSound('move', soundEnabled);
      } else if (plyIndex === -1 && moves.length > 0) {
        playChessSound('select', soundEnabled);
      }
    },
    [analysisResult, moves, soundEnabled, startFen, triggerBrilliantEdit, variant]
  );

  const handleSelectCoachLine = useCallback(
    (line: OpeningCoachLine) => {
      setActiveCoachLineId(line.id);
      setCoachDeviatedAtPly(null);
      startNewGame({
        mode: 'stockfish',
        opponentKind: 'stockfish',
        side: line.side,
        variant: 'standard',
        timeControl: 'none',
      });
      setSidebarTab('coach');
    },
    [startNewGame]
  );

  const handleRetryFromAnalysisPly = useCallback(
    (plyIndex: number) => {
      if (variant === 'crazyhouse' || variant === 'bomb') return;
      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      stockfishService.cancelPending();

      const safePly = Math.max(0, Math.min(plyIndex, moves.length - 1));
      const truncatedMoves = moves.slice(0, safePly);
      const replay = new Chess(startFen || INITIAL_FEN);
      for (const m of truncatedMoves) {
        try {
          replay.move(m.lan);
        } catch {
          try {
            replay.move(m.san);
          } catch {
            break;
          }
        }
      }

      const retryColor: PlayerColor = moves[safePly]?.color ?? replay.turn();
      currentMatchIdRef.current = null;
      singleplayerSessionIdRef.current = null;
      isLoadedArchiveRef.current = false;

      chessRef.current = replay;
      setGameMode('stockfish');
      setOpponentKind('stockfish');
      setHumanColor(retryColor);
      setSideChoice(retryColor);
      setFlipped(retryColor === 'b');
      setFen(replay.fen());
      setMoves(truncatedMoves);
      setTurn(replay.turn());
      setIsCheck(replay.isCheck());
      setGameResult(null);
      setLastMatchEloDelta(null);
      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setViewIndex(null);
      setIsEngineThinking(false);
      setEngineError(null);
      setPremove(null);
      setArrows([]);
      setHighlights([]);
      setIsPlanningMode(false);
      setPlanningMoves([]);
      setPlanningIndex(-1);
      setBoardToolMode('move');
      setHintArrow(null);
      setHintDrop(null);
      setAnalysisResult(null);
      setIsAnalyzing(false);
      setAnalysisError(null);
      setActiveCoachLineId(null);
      setSidebarTab('moves');
      playChessSound('select', soundEnabled);
    },
    [moves, soundEnabled, startFen, variant]
  );

  // Annotation toggles
  const handleToggleArrow = useCallback((arrow: BoardArrow) => {
    setArrows((prev) => {
      const idx = prev.findIndex(
        (a) => a.from === arrow.from && a.to === arrow.to && a.color === arrow.color
      );
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      return [...prev.filter((a) => !(a.from === arrow.from && a.to === arrow.to)), arrow];
    });
  }, []);

  const handleToggleHighlight = useCallback((hl: BoardHighlight) => {
    setHighlights((prev) => {
      const idx = prev.findIndex(
        (h) => h.square === hl.square && h.color === hl.color
      );
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      return [...prev.filter((h) => h.square !== hl.square), hl];
    });
  }, []);

  const handleClearAnnotations = useCallback(() => {
    setArrows([]);
    setHighlights([]);
  }, []);

  // Load match from Archive
  const handleLoadSavedMatch = useCallback(
    (match: SavedMatch, autoAnalyze = false) => {
      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      stockfishService.cancelPending();

      const loadedVariant = match.variant ?? 'standard';
      const loadedSetup = match.crazyhouseSetup ?? 'classic';

      const replay =
        loadedVariant === 'crazyhouse'
          ? replayCrazyhouseChess(match.startFen || INITIAL_FEN, match.moves)
          : loadedVariant === 'bomb'
            ? replayBombChess(match.startFen || INITIAL_FEN, match.moves)
            : (() => {
                const r = new Chess(match.startFen || INITIAL_FEN);
                for (const m of match.moves) {
                  try {
                    r.move(m.lan);
                  } catch {
                    try {
                      r.move(m.san);
                    } catch {
                      break;
                    }
                  }
                }
                return r;
              })();

      currentMatchIdRef.current = match.id;
      isLoadedArchiveRef.current = true;

      chessRef.current = replay;
      setGameMode(match.mode);
      if (match.opponentKind) setOpponentKind(match.opponentKind);
      if (match.stockfishLevel) setStockfishLevel(match.stockfishLevel);
      if (match.botId) setSelectedBotId(match.botId);
      setVariant(loadedVariant);
      setCrazyhouseSetup(loadedSetup);
      setStartFen(match.startFen || INITIAL_FEN);
      setVariantNote(
        loadedVariant === 'bomb'
          ? 'Saved Bomb Chess Match'
          : loadedVariant === 'crazyhouse'
            ? 'Saved Crazyhouse Match'
            : loadedVariant === 'shuffle960'
              ? 'Saved 960 Match'
              : loadedVariant !== 'standard'
                ? 'Saved Variant Match'
                : null
      );
      setHumanColor(match.humanColor);
      setFlipped(match.humanColor === 'b');
      setFen(replay.fen());
      setMoves(match.moves);
      setTurn(replay.turn());
      setIsCheck(safeIsCheck(replay));
      setGameResult({
        winner: match.winner,
        reason: match.reason,
        headline: match.headline,
        detail: `Loaded from Archive · ${match.opponentLabel}`,
      });
      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setViewIndex(match.moves.length > 0 ? 0 : null);
      setIsEngineThinking(false);
      setEngineError(null);
      setPremove(null);
      setArrows([]);
      setHighlights([]);
      setIsPlanningMode(false);
      setPlanningMoves([]);
      setPlanningIndex(-1);
      setBoardToolMode('move');
      setLiveEval(null);
      setHintArrow(null);
      setHintDrop(null);
      setIsFetchingHint(false);
      setAnalysisResult(null);
      setIsAnalyzing(false);
      setAnalysisError(null);
      setAnalysisProgress({ completed: 0, total: 0 });
      setActiveView('play');
      setChessPlayPhase('playing');
      setSidebarTab(
        autoAnalyze && loadedVariant !== 'crazyhouse' && loadedVariant !== 'bomb'
          ? 'analysis'
          : 'moves'
      );

      if (
        autoAnalyze &&
        loadedVariant !== 'crazyhouse' &&
        loadedVariant !== 'bomb' &&
        match.moves.length > 0
      ) {
        const opening = match.startFen === INITIAL_FEN ? detectOpening(match.moves) : null;
        runMatchAnalysis(
          match.moves,
          match.startFen || INITIAL_FEN,
          opening?.matchedPlies ?? 0,
          match.id
        );
      }
    },
    [runMatchAnalysis]
  );

  // Import custom FEN or PGN from ArchiveWorkspace
  const handleImportPositionOrGame = useCallback(
    (rawInput: string, mode: 'play' | 'analyze'): string | null => {
      const input = rawInput.trim();
      if (!input) return 'Paste a valid FEN string or PGN notation first.';

      engineAbortRef.current?.abort();
      analysisAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      stockfishService.cancelPending();

      // 1. Try FEN first
      try {
        const fenChess = new Chess(input);
        const loadedFen = fenChess.fen();

        currentMatchIdRef.current = null;
        singleplayerSessionIdRef.current = null;
        isLoadedArchiveRef.current = false;
        chessRef.current = fenChess;
        setStartFen(loadedFen);
        setVariant('standard');
        setVariantNote('Custom FEN');
        setFen(loadedFen);
        setMoves([]);
        setTurn(fenChess.turn());
        setIsCheck(fenChess.isCheck());
        setHumanColor(fenChess.turn());
        setFlipped(fenChess.turn() === 'b');
        setGameResult(evaluateGameEnd(fenChess));
        setPendingPromotion(null);
        setViewIndex(null);
        setIsEngineThinking(false);
        setEngineError(null);
        setPremove(null);
        setArrows([]);
        setHighlights([]);
        setIsPlanningMode(false);
        setPlanningMoves([]);
        setPlanningIndex(-1);
        setBoardToolMode('move');
        setLiveEval(null);
        setHintArrow(null);
        setHintsUsed(0);
        setAnalysisResult(null);
        setIsAnalyzing(false);
        setAnalysisError(null);
        setActiveView('play');
        setChessPlayPhase('playing');
        setSidebarTab('moves');
        return null;
      } catch {
        // Not a standalone FEN — try PGN below
      }

      // 2. Try PGN
      try {
        const pgnChess = new Chess();
        pgnChess.loadPgn(input);
        const headers = pgnChess.getHeaders();
        const customStart =
          headers.SetUp === '1' && headers.FEN ? headers.FEN : INITIAL_FEN;

        const replay = new Chess(customStart);
        const verboseHistory = pgnChess.history({ verbose: true });
        const importedMoves: MoveRecord[] = [];

        for (const m of verboseHistory) {
          const executed = replay.move(m.lan);
          importedMoves.push({
            ply: importedMoves.length + 1,
            san: executed.san,
            lan: executed.lan,
            from: executed.from,
            to: executed.to,
            fen: replay.fen(),
            color: executed.color,
            isCheck: replay.isCheck(),
            isCheckmate: replay.isCheckmate(),
            isCapture: executed.isCapture(),
            isCastle: executed.isKingsideCastle() || executed.isQueensideCastle(),
            isPromotion: executed.isPromotion(),
          });
        }

        const ended = evaluateGameEnd(replay);
        const hasMoves = importedMoves.length > 0;

        currentMatchIdRef.current = null;
        singleplayerSessionIdRef.current = null;
        isLoadedArchiveRef.current = mode === 'analyze';
        chessRef.current = replay;
        setStartFen(customStart);
        setVariant('standard');
        setVariantNote(customStart === INITIAL_FEN ? 'Imported PGN' : 'Imported Custom PGN');
        setGameMode(mode === 'analyze' && hasMoves ? 'two-player' : gameMode);
        setFen(replay.fen());
        setMoves(importedMoves);
        setTurn(replay.turn());
        setIsCheck(replay.isCheck());
        setHumanColor(replay.turn());
        setFlipped(false);
        setGameResult(
          ended ??
            (mode === 'analyze' && hasMoves
              ? {
                  winner: 'draw',
                  reason: 'agreement',
                  headline: 'Imported PGN Ready for Review',
                  detail: `${importedMoves.length} half-moves loaded.`,
                }
              : null)
        );
        setPendingPromotion(null);
        setViewIndex(hasMoves ? 0 : null);
        setIsEngineThinking(false);
        setEngineError(null);
        setPremove(null);
        setArrows([]);
        setHighlights([]);
        setIsPlanningMode(false);
        setPlanningMoves([]);
        setPlanningIndex(-1);
        setBoardToolMode('move');
        setLiveEval(null);
        setHintArrow(null);
        setHintsUsed(0);
        setAnalysisResult(null);
        setIsAnalyzing(false);
        setAnalysisError(null);
        setActiveView('play');
        setChessPlayPhase('playing');
        setSidebarTab(mode === 'analyze' && hasMoves ? 'analysis' : 'moves');

        if (mode === 'analyze' && hasMoves) {
          const opening =
            customStart === INITIAL_FEN ? detectOpening(importedMoves) : null;
          runMatchAnalysis(
            importedMoves,
            customStart,
            opening?.matchedPlies ?? 0,
            null
          );
        }

        return null;
      } catch {
        return 'Could not parse FEN or PGN. Check notation and try again.';
      }
    },
    [gameMode, runMatchAnalysis]
  );

  // Keyboard shortcuts for history review and board flip in Play view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeGame !== 'chess' || activeView !== 'play') return;
      if (pendingPromotion) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (isPlanningMode) {
          e.preventDefault();
          setPlanningIndex((idx) => Math.max(-1, idx - 1));
          return;
        }
        if (moves.length === 0) return;
        e.preventDefault();
        const nextIdx =
          viewIndex === null
            ? moves.length - 2 >= -1
              ? moves.length - 2
              : -1
            : Math.max(-1, viewIndex - 1);
        handleSelectHistoryPly(nextIdx);
      } else if (e.key === 'ArrowRight') {
        if (isPlanningMode) {
          e.preventDefault();
          setPlanningIndex((idx) => Math.min(planningMoves.length - 1, idx + 1));
          return;
        }
        if (viewIndex === null) return;
        e.preventDefault();
        const nextIdx = viewIndex + 1 >= moves.length - 1 ? null : viewIndex + 1;
        handleSelectHistoryPly(nextIdx);
      } else if (e.key.toLowerCase() === 'f') {
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeGame,
    activeView,
    handleSelectHistoryPly,
    isPlanningMode,
    moves.length,
    pendingPromotion,
    planningMoves.length,
    viewIndex,
  ]);

  // Displayed board state (live, historical, or planning line)
  const isReviewingHistory = viewIndex !== null;
  const displayFen = useMemo(() => {
    if (viewIndex === null) return fen;
    if (viewIndex < 0) return startFen;
    return moves[viewIndex]?.fen ?? fen;
  }, [fen, moves, startFen, viewIndex]);

  const effectiveDisplayFen = isPlanningMode ? planningCurrentFen : displayFen;
  const effectiveTurn: PlayerColor = useMemo(() => {
    if (!isPlanningMode) return turn;
    return planningCurrentFen.split(' ')[1] === 'b' ? 'b' : 'w';
  }, [isPlanningMode, planningCurrentFen, turn]);

  const displayLastMove = useMemo(() => {
    if (isPlanningMode) {
      if (planningIndex >= 0) {
        const pm = planningMoves[planningIndex];
        return pm ? { from: pm.from, to: pm.to, isCapture: pm.isCapture } : null;
      }
      return null;
    }
    if (viewIndex === null) {
      const last = moves[moves.length - 1];
      return last
        ? { from: last.from, to: last.to, isCapture: last.isCapture }
        : null;
    }
    if (viewIndex < 0) return null;
    const item = moves[viewIndex];
    return item ? { from: item.from, to: item.to, isCapture: item.isCapture } : null;
  }, [isPlanningMode, moves, planningIndex, planningMoves, viewIndex]);

  const checkedKingSquare = useMemo(
    () => findCheckedKingSquare(effectiveDisplayFen),
    [effectiveDisplayFen]
  );

  const materialStats = useMemo(
    () => computeMaterialAndCaptures(effectiveDisplayFen, startFen),
    [effectiveDisplayFen, startFen]
  );

  const enterPlanningMode = useCallback(
    (overridePlyIndex?: number) => {
      if (gameMode === 'lichess' && !gameResult) return;
      let anchorFen = displayFen;
      let label = 'Live Position';

      if (overridePlyIndex !== undefined) {
        setViewIndex(overridePlyIndex);
        if (overridePlyIndex < 0) {
          anchorFen = startFen;
          label = 'Start Position';
        } else {
          const mv = moves[overridePlyIndex];
          anchorFen = mv?.fen ?? startFen;
          label = mv
            ? `After ${Math.ceil((overridePlyIndex + 1) / 2)}${mv.color === 'w' ? '.' : '...'} ${mv.san}`
            : 'Start Position';
        }
      } else if (viewIndex === -1) {
        anchorFen = startFen;
        label = 'Start Position';
      } else if (viewIndex !== null) {
        const mv = moves[viewIndex];
        anchorFen = mv?.fen ?? displayFen;
        label = mv
          ? `After ${Math.ceil((viewIndex + 1) / 2)}${mv.color === 'w' ? '.' : '...'} ${mv.san}`
          : 'History';
      } else if (moves.length === 0) {
        label = 'Start Position';
      } else {
        const last = moves[moves.length - 1];
        label = `After ${Math.ceil(moves.length / 2)}${last.color === 'w' ? '.' : '...'} ${last.san}`;
      }

      setPendingPromotion(null);
      setSelectedDropPiece(null);
      setPremove(null);
      setHintArrow(null);
      setHintDrop(null);
      setPlanningAnchorFen(anchorFen);
      setPlanningAnchorLabel(label);
      setPlanningMoves([]);
      setPlanningIndex(-1);
      setBoardToolMode('move');
      setIsPlanningMode(true);
      playChessSound('select', soundEnabled);
    },
    [displayFen, gameMode, gameResult, moves, soundEnabled, startFen, viewIndex]
  );

  const exitPlanningMode = useCallback(() => {
    setIsPlanningMode(false);
    setPlanningMoves([]);
    setPlanningIndex(-1);
    setPendingPromotion(null);
    playChessSound('select', soundEnabled);
  }, [soundEnabled]);

  const resetPlanningLine = useCallback(() => {
    setPlanningMoves([]);
    setPlanningIndex(-1);
    setPendingPromotion(null);
    playChessSound('select', soundEnabled);
  }, [soundEnabled]);

  const canUndo =
    gameMode !== 'online' &&
    gameMode !== 'lichess' &&
    !gameResult &&
    !isAnalyzing &&
    moves.length > 0 &&
    !(gameMode === 'stockfish' && humanColor === 'b' && moves.length === 1);

  const pgnString = useMemo(() => {
    if (variant === 'crazyhouse' || variant === 'bomb') {
      const pairs: string[] = [];
      for (let i = 0; i < moves.length; i += 2) {
        const moveNum = Math.floor(i / 2) + 1;
        const wSan = moves[i]?.san ?? '';
        const bSan = moves[i + 1]?.san;
        pairs.push(bSan ? `${moveNum}. ${wSan} ${bSan}` : `${moveNum}. ${wSan}`);
      }
      const tag = variant === 'bomb' ? 'Atomic' : 'Crazyhouse';
      return `[Variant "${tag}"]\n${pairs.join(' ')}`;
    }
    try {
      return chessRef.current.pgn();
    } catch {
      return '';
    }
  }, [fen, moves, variant]);

  const displayMoves = useMemo(() => {
    if (viewIndex === null) return moves;
    if (viewIndex < 0) return [];
    return moves.slice(0, viewIndex + 1);
  }, [moves, viewIndex]);

  const crazyhouseState = useMemo(() => {
    if (variant !== 'crazyhouse') return null;
    return computeCrazyhouseState(startFen, displayMoves, crazyhouseSetup);
  }, [crazyhouseSetup, displayMoves, startFen, variant]);

  const legalDropSquares = useMemo(() => {
    if (
      variant !== 'crazyhouse' ||
      !canInteractWithBoard ||
      !selectedDropPiece ||
      !crazyhouseState
    ) {
      return null;
    }
    if ((crazyhouseState[turn]?.[selectedDropPiece] ?? 0) <= 0) return null;
    const temp = new Chess();
    try {
      temp.load(displayFen, { skipValidation: true });
    } catch {
      return null;
    }
    return new Set<Square>(getCrazyhouseLegalDropSquares(temp, turn, selectedDropPiece));
  }, [canInteractWithBoard, crazyhouseState, displayFen, selectedDropPiece, turn, variant]);

  const canShowEvalBar =
    activeGame === 'chess' &&
    activeView === 'play' &&
    chessPlayPhase === 'playing' &&
    variant !== 'crazyhouse' &&
    variant !== 'bomb' &&
    variant !== 'fog-of-war' &&
    !(gameMode === 'online' && !gameResult) &&
    !(gameMode === 'lichess' && !gameResult);

  const analysisDisplayedEval = useMemo(() => {
    if (!analysisResult) return null;
    if (viewIndex === -1) return analysisResult.startEval;
    const idx = viewIndex === null ? moves.length - 1 : viewIndex;
    if (idx < 0) return analysisResult.startEval;
    return analysisResult.moves[idx]?.evalAfter ?? analysisResult.startEval;
  }, [analysisResult, moves.length, viewIndex]);

  const isAiTurnPending =
    activeGame === 'chess' &&
    activeView === 'play' &&
    chessPlayPhase === 'playing' &&
    !isPlanningMode &&
    gameMode === 'stockfish' &&
    !gameResult &&
    !isAnalyzing &&
    turn !== humanColor;

  // Real-time check for brilliant rook sacrifices during play or planning
  useEffect(() => {
    if (!pendingRookSacCheck) return;
    if (isAnalyzing || isEngineThinking || isFetchingHint || isAiTurnPending) return;

    let cancelled = false;
    const controller = new AbortController();
    const target = pendingRookSacCheck;

    const runCheck = async () => {
      try {
        const cachedBefore = liveEvalCacheRef.current.get(target.fenBefore);
        const evalBefore =
          cachedBefore ??
          (await stockfishService.evaluatePosition(
            [],
            target.color,
            110,
            controller.signal,
            target.fenBefore,
            12
          ));
        if (cancelled || controller.signal.aborted) return;
        liveEvalCacheRef.current.set(target.fenBefore, evalBefore);

        const afterTurn: PlayerColor = target.color === 'w' ? 'b' : 'w';
        const cachedAfter = liveEvalCacheRef.current.get(target.fenAfter);
        const evalAfter =
          cachedAfter ??
          (await stockfishService.evaluatePosition(
            [],
            afterTurn,
            110,
            controller.signal,
            target.fenAfter,
            12
          ));
        if (cancelled || controller.signal.aborted) return;
        liveEvalCacheRef.current.set(target.fenAfter, evalAfter);

        if (
          checkMoveIsBrilliant({
            fenBefore: target.fenBefore,
            playedLan: target.lan,
            evalBefore,
            evalAfter,
            color: target.color,
          })
        ) {
          const rookSac = isRookSacrifice(target.fenBefore, target.lan);
          const fromSq = target.lan.slice(0, 2) as Square;
          const toSq = target.lan.slice(2, 4) as Square;
          let landedPiece: { type: PieceSymbol; color: PlayerColor } | undefined;
          try {
            const afterBoard = new Chess();
            afterBoard.load(target.fenAfter, { skipValidation: true });
            landedPiece = afterBoard.get(toSq);
          } catch {
            // Ignore
          }
          playChessSound(rookSac ? 'rookSacrifice' : 'brilliantEdit', soundEnabled);
          triggerBrilliantEdit({
            square: toSq,
            from: fromSq,
            san: target.san,
            isRookSac: rookSac,
            pieceType: landedPiece?.type,
            pieceColor: landedPiece?.color ?? target.color,
            fenBefore: target.fenBefore,
            fenAfter: target.fenAfter,
          });
        }
      } catch {
        // Ignore cancelled evaluation searches
      } finally {
        if (!cancelled) {
          setPendingRookSacCheck((cur) => (cur === target ? null : cur));
        }
      }
    };

    void runCheck();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isAiTurnPending, isAnalyzing, isEngineThinking, isFetchingHint, pendingRookSacCheck, soundEnabled, triggerBrilliantEdit]);

  // Live background Stockfish evaluation for the Advantage Bar (solo, planning, and review)
  useEffect(() => {
    if (!canShowEvalBar || !showEvalBar) return;
    if (!isPlanningMode && analysisDisplayedEval) return;
    if (isAnalyzing || isEngineThinking || isFetchingHint || pendingRookSacCheck || isAiTurnPending) return;

    const cached = liveEvalCacheRef.current.get(effectiveDisplayFen);
    if (cached) {
      setLiveEval(cached);
      return;
    }

    try {
      const checkBoard = new Chess();
      checkBoard.load(effectiveDisplayFen, { skipValidation: true });
      if (checkBoard.isCheckmate()) {
        const winnerSign = checkBoard.turn() === 'w' ? -1 : 1;
        const mateEv: PositionEval = { cp: winnerSign * 10000, mate: 0, bestMove: '' };
        liveEvalCacheRef.current.set(effectiveDisplayFen, mateEv);
        setLiveEval(mateEv);
        return;
      }
      if (checkBoard.isStalemate() || checkBoard.isInsufficientMaterial()) {
        const drawEv: PositionEval = { cp: 0, mate: null, bestMove: '' };
        liveEvalCacheRef.current.set(effectiveDisplayFen, drawEv);
        setLiveEval(drawEv);
        return;
      }
    } catch {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      stockfishService
        .evaluatePosition([], effectiveTurn, 130, controller.signal, effectiveDisplayFen, 12)
        .then((ev) => {
          if (controller.signal.aborted) return;
          if (liveEvalCacheRef.current.size > 150) {
            liveEvalCacheRef.current.clear();
          }
          liveEvalCacheRef.current.set(effectiveDisplayFen, ev);
          setLiveEval(ev);
        })
        .catch(() => {
          // Ignore cancelled background searches when higher-priority AI moves run
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    analysisDisplayedEval,
    canShowEvalBar,
    effectiveDisplayFen,
    effectiveTurn,
    isAiTurnPending,
    isAnalyzing,
    isEngineThinking,
    isFetchingHint,
    isPlanningMode,
    pendingRookSacCheck,
    showEvalBar,
  ]);

  const currentDisplayedEval: PositionEval | null = useMemo(() => {
    if (!canShowEvalBar || !showEvalBar) return null;
    if (isPlanningMode) return liveEval;
    return analysisDisplayedEval ?? liveEval;
  }, [analysisDisplayedEval, canShowEvalBar, isPlanningMode, liveEval, showEvalBar]);

  const bestMoveArrow = useMemo(() => {
    if (isPlanningMode) return null;
    if (coachPlanArrow) return coachPlanArrow;
    if (!analysisDisplayedEval?.bestMove || analysisDisplayedEval.bestMove.length < 4) {
      return null;
    }
    return {
      from: analysisDisplayedEval.bestMove.slice(0, 2),
      to: analysisDisplayedEval.bestMove.slice(2, 4),
    };
  }, [analysisDisplayedEval, coachPlanArrow, isPlanningMode]);

  const coachHintArrow = useMemo(() => {
    if (
      isPlanningMode ||
      (gameMode === 'lichess' && !gameResult) ||
      !activeCoachLine ||
      !coachShowArrow ||
      isCoachDeviated ||
      viewIndex !== null ||
      gameResult ||
      turn !== humanColor ||
      coachMatchedCount >= activeCoachLine.steps.length
    ) {
      return null;
    }
    const next = activeCoachLine.steps[coachMatchedCount];
    if (!next || next.lan.length < 4) return null;
    return {
      from: next.lan.slice(0, 2),
      to: next.lan.slice(2, 4),
    };
  }, [activeCoachLine, coachMatchedCount, coachShowArrow, gameMode, gameResult, humanColor, isCoachDeviated, isPlanningMode, turn, viewIndex]);

  const currentMoveMarker = useMemo(() => {
    if (isPlanningMode || !analysisResult) return null;
    if (viewIndex === -1) return null;
    const idx = viewIndex === null ? moves.length - 1 : viewIndex;
    if (idx < 0) return null;
    const item = analysisResult.moves[idx];
    if (!item) return null;
    return {
      square: item.to,
      classification: item.classification,
    };
  }, [analysisResult, isPlanningMode, moves.length, viewIndex]);

  const allowPremove =
    !isPlanningMode &&
    activeView === 'play' &&
    (gameMode === 'stockfish' ||
      (gameMode === 'lichess' &&
        activeLichessGame?.variantKey === 'standard' &&
        (activeLichessGame?.status === 'started' || activeLichessGame?.status === 'created'))) &&
    !gameResult &&
    !isReviewingHistory &&
    !isAnalyzing &&
    turn !== humanColor;

  const hintsRemaining =
    gameMode === 'lichess'
      ? 0
      : gameMode === 'stockfish'
        ? Math.max(0, MAX_ENGINE_HINTS - hintsUsed)
        : null;
  const canRequestHint =
    gameMode !== 'lichess' &&
    canInteractWithBoard &&
    !isFetchingHint &&
    (hintsRemaining === null || hintsRemaining > 0);

  const fogVisibleSquares = useMemo(() => {
    if (variant !== 'fog-of-war' || gameResult || isReviewingHistory) {
      return null;
    }
    const viewerColor: PlayerColor =
      gameMode === 'stockfish' || gameMode === 'online' || gameMode === 'lichess' ? humanColor : turn;
    return computeFogVisibleSquares(displayFen, viewerColor);
  }, [displayFen, gameMode, gameResult, humanColor, isReviewingHistory, turn, variant]);

  const threeCheckCounts = useMemo(() => {
    if (variant !== 'three-check') return null;
    const slice =
      viewIndex === null
        ? moves
        : viewIndex < 0
        ? []
        : moves.slice(0, viewIndex + 1);
    return getThreeCheckCounts(slice);
  }, [moves, variant, viewIndex]);

  const racingKingRanks = useMemo(() => {
    if (variant !== 'racing-kings') return null;
    const temp = new Chess();
    try {
      temp.load(displayFen);
    } catch {
      return null;
    }
    const wSq = findKingSquare(temp, 'w');
    const bSq = findKingSquare(temp, 'b');
    return {
      w: wSq ? Number(wSq[1]) : 1,
      b: bSq ? Number(bSq[1]) : 1,
    };
  }, [displayFen, variant]);

  const getVariantPlayerBadge = (color: PlayerColor): string | null => {
    if (threeCheckCounts) {
      return `${threeCheckCounts[color]}/3 checks`;
    }
    if (racingKingRanks) {
      return `Rank ${racingKingRanks[color]}/8`;
    }
    return null;
  };

  // Top & Bottom PlayerBar assignments based on board orientation
  const topColor: PlayerColor = flipped ? 'w' : 'b';
  const bottomColor: PlayerColor = flipped ? 'b' : 'w';

  const getPlayerLabel = (color: PlayerColor) => {
    if (gameMode === 'stockfish') {
      if (color === humanColor) return 'You';
      if (opponentKind === 'coach') return currentCoach.name;
      if (opponentKind === 'bot') return currentBot.name;
      return `Stockfish · ${currentLevelConfig.name}`;
    }
    if (gameMode === 'online' && activeOnlineGame) {
      if (color === 'w') return activeOnlineGame.hostColor === 'w' ? activeOnlineGame.hostName : activeOnlineGame.guestName || 'Opponent';
      return activeOnlineGame.hostColor === 'b' ? activeOnlineGame.hostName : activeOnlineGame.guestName || 'Opponent';
    }
    if (gameMode === 'lichess' && activeLichessGame) {
      const side = color === 'w' ? activeLichessGame.white : activeLichessGame.black;
      return side.title ? `${side.title} ${side.name}` : side.name;
    }
    return color === 'w' ? 'Player 1' : 'Player 2';
  };

  const getPlayerStaffBadge = (color: PlayerColor) => {
    if (gameMode === 'stockfish') {
      if (color === humanColor && firebaseUser) {
        return staffBadges.get(firebaseUser.uid) ?? null;
      }
      return null;
    }
    if (gameMode === 'online' && activeOnlineGame) {
      const seatUid =
        color === 'w'
          ? activeOnlineGame.whiteUid ||
            (activeOnlineGame.hostColor === 'w'
              ? activeOnlineGame.hostUid
              : activeOnlineGame.guestUid)
          : activeOnlineGame.blackUid ||
            (activeOnlineGame.hostColor === 'b'
              ? activeOnlineGame.hostUid
              : activeOnlineGame.guestUid);
      return seatUid ? staffBadges.get(seatUid) ?? null : null;
    }
    return null;
  };

  const getPlayerSubtitle = (color: PlayerColor) => {
    if (gameMode === 'stockfish') {
      if (color === humanColor) return getChessRankTitle(chessElo.rating);
      if (opponentKind === 'coach') return `${currentCoach.title} · Coach`;
      if (opponentKind === 'bot') return currentBot.tagline;
      return `Lv ${currentLevelConfig.level}`;
    }
    if (gameMode === 'lichess' && activeLichessGame) {
      return `Lichess · ${activeLichessGame.rated ? 'Rated' : 'Casual'} ${color === 'w' ? 'White' : 'Black'}`;
    }
    return color === 'w' ? 'White' : 'Black';
  };

  const getPlayerElo = (color: PlayerColor): number | null => {
    if (gameMode === 'two-player') return null;
    if (gameMode === 'lichess' && activeLichessGame) {
      const side = color === 'w' ? activeLichessGame.white : activeLichessGame.black;
      return side.rating ?? null;
    }
    if (color === humanColor) return chessElo.rating;
    if (gameMode === 'stockfish') {
      if (opponentKind === 'coach') return currentCoach.numericElo;
      return opponentKind === 'bot' ? currentBot.numericElo : currentLevelConfig.numericElo;
    }
    return DEFAULT_CHESS_ELO;
  };

  const getPlayerEloDelta = (color: PlayerColor): number | null => {
    if (!lastMatchEloDelta || gameMode === 'two-player' || gameMode === 'lichess') return null;
    return color === humanColor ? lastMatchEloDelta.delta : null;
  };

  const handleSelectHub = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('hub');
  }, []);

  useAndroidBackButton(() => {
    if (activePrank) {
      setActivePrank(null);
      return true;
    }
    if (adminModalOpen) {
      setAdminModalOpen(false);
      return true;
    }
    if (reportModalOpen) {
      setReportModalOpen(false);
      return true;
    }
    if (pmModalOpen) {
      setPmModalOpen(false);
      return true;
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return true;
    }
    if (allGamesMenuOpen) {
      setAllGamesMenuOpen(false);
      return true;
    }
    if (activeGame !== 'hub') {
      handleSelectHub();
      return true;
    }
    return false;
  });

  const handleSelectChess = useCallback(
    (chessView?: AppView) => {
      setActiveGame('chess');
      const targetView = chessView ?? 'play';
      setActiveView(targetView);
      if (targetView === 'play') {
        if (moves.length === 0 && !activeOnlineGame && !pendingInviteGame && !activeLichessGameId) {
          setChessPlayPhase('setup');
        } else {
          setChessPlayPhase('playing');
        }
      }
    },
    [activeLichessGameId, activeOnlineGame, moves.length, pendingInviteGame]
  );

  const handleSelectSki = useCallback((mapId?: SkiMapId) => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('ski');
    if (mapId) {
      setRequestedSkiMapId(mapId);
      setRequestedSkiNonce((n) => n + 1);
    } else {
      setRequestedSkiMapId(null);
    }
  }, []);

  const handleSelectPool = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('pool');
  }, []);

  const handleSelectHeist = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('heist');
  }, []);

  const handleSelectDrift = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('drift');
  }, []);

  const handleSelectBrawl = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('brawl');
  }, []);

  const handleSelectStriker = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('striker');
  }, []);

  const handleSelectReferee = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('referee');
  }, []);

  const handleSelectSketch = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('sketch');
  }, []);

  const handleSelectHookshot = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('hookshot');
  }, []);

  const handleSelectAutobahn = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('autobahn');
  }, []);

  const handleSelectBatCave = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('batcave');
  }, []);

  const handleSelectBlockBlast = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('blockblast');
  }, []);

  const handleSelectBrickBlitz = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('brickblitz');
  }, []);

  const handleSelectDinoRunner = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('dinorunner');
  }, []);

  const handleSelectPixelpfad = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('pixelpfad');
  }, []);

  const handleSelectMetroDash = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('metrodash');
  }, []);

  const handleSelectCrownClash = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('crownclash');
  }, []);

  const handleSelectCasino = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('casino');
  }, []);

  const handleSelectLeaderboards = useCallback(() => {
    engineAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    stockfishService.cancelPending();
    setIsEngineThinking(false);
    setIsFetchingHint(false);
    setActiveGame('leaderboards');
  }, []);

  const handleSaveNickname = useCallback(
    async (rawName: string): Promise<string> => {
      const saved = await saveUserNickname(firebaseUser, rawName, { markCustom: true });
      setOnlineNickname(saved);
      setHasSavedNickname(!isDefaultNickname(saved));
      if (firebaseUser) {
        void syncMyLeaderboardEntry({
          user: firebaseUser,
          nickname: saved,
          force: true,
        });
        void publishOnlinePresence({
          user: firebaseUser,
          nickname: saved,
          activeGame: activeGame === 'casino' || activeGame === 'pixelpfad' || activeGame === 'metrodash' || activeGame === 'crownclash' || activeGame === 'leaderboards' ? 'hub' : activeGame,
        });
      }
      return saved;
    },
    [activeGame, firebaseUser]
  );

  useEffect(() => {
    if (settingsOpen) {
      setSettingsNicknameDraft(onlineNickname);
      setSettingsNicknameSaved(false);
      setSettingsNicknameError(null);
    }
  }, [onlineNickname, settingsOpen]);

  const handleLaunchArcadeGame = useCallback(
    (game: ArcadeGameId) => {
      switch (game) {
        case 'chess':
          handleSelectChess();
          break;
        case 'ski':
          handleSelectSki();
          break;
        case 'pool':
          handleSelectPool();
          break;
        case 'heist':
          handleSelectHeist();
          break;
        case 'drift':
          handleSelectDrift();
          break;
        case 'brawl':
          handleSelectBrawl();
          break;
        case 'striker':
          handleSelectStriker();
          break;
        case 'referee':
          handleSelectReferee();
          break;
        case 'sketch':
          handleSelectSketch();
          break;
        case 'hookshot':
          handleSelectHookshot();
          break;
        case 'autobahn':
          handleSelectAutobahn();
          break;
        case 'batcave':
          handleSelectBatCave();
          break;
        case 'blockblast':
          handleSelectBlockBlast();
          break;
        case 'brickblitz':
          handleSelectBrickBlitz();
          break;
        case 'dinorunner':
          handleSelectDinoRunner();
          break;
        case 'casino':
          handleSelectCasino();
          break;
      }
    },
    [
      handleSelectAutobahn,
      handleSelectBatCave,
      handleSelectBlockBlast,
      handleSelectBrawl,
      handleSelectBrickBlitz,
      handleSelectCasino,
      handleSelectChess,
      handleSelectDinoRunner,
      handleSelectDrift,
      handleSelectHeist,
      handleSelectHookshot,
      handleSelectPool,
      handleSelectReferee,
      handleSelectSketch,
      handleSelectSki,
      handleSelectStriker,
    ]
  );

  const chessNavItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'play', label: 'Play', icon: <Swords className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'puzzles', label: 'Puzzles', icon: <Puzzle className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'learn', label: 'Learn', icon: <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'endgames', label: 'Endgames', icon: <Crown className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'archive', label: 'Archive', icon: <Archive className="w-3.5 h-3.5" aria-hidden="true" /> },
  ];

  const gameNavItems: {
    id: 'hub' | 'leaderboards' | 'chess' | 'ski' | 'pool' | 'heist' | 'drift' | 'brawl' | 'striker' | 'referee' | 'sketch' | 'hookshot' | 'autobahn' | 'batcave' | 'blockblast' | 'brickblitz' | 'dinorunner' | 'pixelpfad' | 'metrodash' | 'crownclash' | 'casino';
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'hub',
      label: 'Games',
      icon: <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectHub,
    },
    {
      id: 'leaderboards',
      label: 'Leaderboards',
      icon: <Trophy className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectLeaderboards,
    },
    {
      id: 'chess',
      label: 'Chess',
      icon: <Swords className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: () => handleSelectChess(),
    },
    {
      id: 'ski',
      label: 'Cork7 Ski',
      icon: <Mountain className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: () => handleSelectSki(),
    },
    {
      id: 'pool',
      label: 'Pool 2.0',
      icon: <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectPool,
    },
    {
      id: 'heist',
      label: 'Metro Heist',
      icon: <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectHeist,
    },
    {
      id: 'drift',
      label: 'Apex Drift',
      icon: <Gauge className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectDrift,
    },
    {
      id: 'brawl',
      label: 'Brawl',
      icon: <Zap className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectBrawl,
    },
    {
      id: 'striker',
      label: 'Striker 3D',
      icon: <Target className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectStriker,
    },
    {
      id: 'referee',
      label: 'Referee Sim',
      icon: <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectReferee,
    },
    {
      id: 'sketch',
      label: 'SketchRush',
      icon: <Palette className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectSketch,
    },
    {
      id: 'hookshot',
      label: 'Hookshot',
      icon: <Anchor className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectHookshot,
    },
    {
      id: 'autobahn',
      label: 'Autobahn',
      icon: <CarFront className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectAutobahn,
    },
    {
      id: 'batcave',
      label: 'Bat Cave',
      icon: <Moon className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectBatCave,
    },
    {
      id: 'blockblast',
      label: 'Block Blast',
      icon: <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectBlockBlast,
    },
    {
      id: 'brickblitz',
      label: 'Brick Blitz',
      icon: <Blocks className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectBrickBlitz,
    },
    {
      id: 'dinorunner',
      label: 'Dino Runner',
      icon: <Rocket className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectDinoRunner,
    },
    {
      id: 'pixelpfad',
      label: 'Pixelpfad',
      icon: <Mountain className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectPixelpfad,
    },
    {
      id: 'metrodash',
      label: 'Metro Dash',
      icon: <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectMetroDash,
    },
    {
      id: 'crownclash',
      label: 'Crown Clash',
      icon: <Crown className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectCrownClash,
    },
    {
      id: 'casino',
      label: 'Grand Salon',
      icon: <Spade className="w-3.5 h-3.5" aria-hidden="true" />,
      onClick: handleSelectCasino,
    },
  ];

  const isGameDisabledForPlayer = (id: string) => {
    if (adminStatus.isAdmin) return false;
    return globalArcadeConfig.disabledGames.includes(id as AdminControlledGameId);
  };

  const visibleGameNavItems = gameNavItems.filter((item) => {
    if (item.id === 'hub' || item.id === 'leaderboards') return true;
    return !isGameDisabledForPlayer(item.id);
  });

  const desktopGameNavItems = visibleGameNavItems.filter(
    (item) => item.id !== 'hub' && item.id !== 'leaderboards'
  );
  const primaryDesktopNavIds = new Set(['chess', 'drift', 'sketch', 'autobahn', 'pool', 'ski']);
  const primaryDesktopNavItems = desktopGameNavItems.filter((item) => primaryDesktopNavIds.has(item.id));
  const overflowDesktopNavItems = desktopGameNavItems.filter((item) => !primaryDesktopNavIds.has(item.id));
  const isOverflowGameActive = overflowDesktopNavItems.some((item) => item.id === activeGame);

  const bannerKey = `${globalArcadeConfig.bannerTone}:${globalArcadeConfig.bannerTitle}:${globalArcadeConfig.bannerMessage}`;
  const showAnnouncementBanner =
    globalArcadeConfig.bannerEnabled &&
    Boolean(globalArcadeConfig.bannerTitle || globalArcadeConfig.bannerMessage) &&
    bannerDismissedKey !== bannerKey;
  const activeGameBlockedForPlayer =
    activeGame !== 'hub' &&
    activeGame !== 'leaderboards' &&
    isGameDisabledForPlayer(activeGame);

  useEffect(() => {
    if (activeGameBlockedForPlayer) {
      setActiveGame('hub');
    }
  }, [activeGameBlockedForPlayer]);

  useEffect(() => {
    if (!firebaseUser || playerAlerts.length === 0) return;
    const nowMs = Date.now();
    for (const alert of playerAlerts) {
      if (consumedPrankIdsRef.current.has(alert.id)) continue;
      const fx = parsePrankEffectFromAlert(alert);
      if (!fx) continue;
      const matchesTarget = alert.targetUid
        ? alert.targetUid === firebaseUser.uid
        : alert.targetGame === 'all' || alert.targetGame === activeGame;
      if (!matchesTarget) continue;

      consumedPrankIdsRef.current.add(alert.id);
      try {
        const nextList = Array.from(consumedPrankIdsRef.current).slice(-80);
        window.localStorage.setItem('sq8_consumed_prank_fx_v1', JSON.stringify(nextList));
      } catch {
        // ignore storage quota errors
      }

      if (alert.createdAtMs === 0 || nowMs - alert.createdAtMs <= 120_000) {
        setActivePrank(fx);
        break;
      }
    }
  }, [activeGame, firebaseUser, playerAlerts]);

  const visiblePlayerAlerts = useMemo(() => {
    return playerAlerts.filter((a) => {
      if (parsePrankEffectFromAlert(a)) return false;
      if (dismissedAlertIds.includes(a.id)) return false;
      if (a.targetUid) {
        return firebaseUser ? a.targetUid === firebaseUser.uid : false;
      }
      return a.targetGame === 'all' || a.targetGame === activeGame;
    });
  }, [activeGame, dismissedAlertIds, firebaseUser, playerAlerts]);

  const handleDismissPrank = useCallback(() => {
    setActivePrank(null);
  }, []);

  const dismissPlayerAlert = useCallback((alertId: string) => {
    setDismissedAlertIds((prev) => {
      if (prev.includes(alertId)) return prev;
      const next = [...prev.slice(-49), alertId];
      try {
        window.localStorage.setItem('sq8_dismissed_alerts_v1', JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const totalUnreadPlayerPms = useMemo(
    () => myAdminPms.reduce((sum, t) => sum + t.unreadForPlayer, 0),
    [myAdminPms]
  );

  const latestUnreadPm = useMemo(
    () => myAdminPms.find((t) => t.unreadForPlayer > 0) ?? null,
    [myAdminPms]
  );

  const showPmNotificationStrip =
    totalUnreadPlayerPms > 0 &&
    Boolean(latestUnreadPm) &&
    (latestUnreadPm?.updatedAtMs ?? 0) >= dismissedPmBannerAtMs;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] dark:bg-[#0E0E0D] text-stone-900 dark:text-stone-100 transition-colors">
      {/* Live Update Mode Countdown Banner */}
      {updateRemainingSeconds !== null && (
        <div
          role="alert"
          aria-live="polite"
          className="border-b border-amber-400/80 dark:border-amber-700/80 bg-amber-100 dark:bg-amber-950/90 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-100"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300 animate-spin" aria-hidden="true" />
              <div className="min-w-0">
                <span className="font-mono font-bold tabular-nums mr-2">
                  Auto-refresh in {Math.floor(updateRemainingSeconds / 60)}:
                  {String(updateRemainingSeconds % 60).padStart(2, '0')}
                </span>
                <span className="font-medium">
                  {globalArcadeConfig.updateMessage}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={triggerManualUpdateRefresh}
              className="rounded-md bg-amber-700 hover:bg-amber-800 px-3 py-1 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              Refresh Now
            </button>
          </div>
        </div>
      )}

      {/* Admin Maintenance Bypass Strip */}
      {globalArcadeConfig.maintenanceMode && adminStatus.isAdmin && (
        <div className="border-b border-rose-300/70 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/60 px-4 py-2 text-xs text-rose-900 dark:text-rose-200">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <span className="font-semibold">
              Maintenance Lock is ON — Regular players see the maintenance screen.
            </span>
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              className="rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 whitespace-nowrap"
            >
              Manage
            </button>
          </div>
        </div>
      )}

      {/* Cross-Site Live Announcement Banner */}
      {showAnnouncementBanner && (
        <div
          className={`border-b px-4 py-2.5 text-xs ${
            globalArcadeConfig.bannerTone === 'warning'
              ? 'border-amber-300/80 dark:border-amber-900/80 bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200'
              : globalArcadeConfig.bannerTone === 'info'
                ? 'border-sky-300/80 dark:border-sky-900/80 bg-sky-50 dark:bg-sky-950/60 text-sky-950 dark:text-sky-200'
                : 'border-emerald-300/80 dark:border-emerald-900/80 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200'
          }`}
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 truncate sm:whitespace-normal">
                {globalArcadeConfig.bannerTitle && (
                  <strong className="font-semibold mr-1.5">
                    {globalArcadeConfig.bannerTitle}
                  </strong>
                )}
                <span>{globalArcadeConfig.bannerMessage}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissedKey(bannerKey)}
              aria-label="Dismiss announcement"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Targeted Admin Direct / Channel Alerts */}
      {visiblePlayerAlerts.map((alert) => (
        <div
          key={alert.id}
          role="alert"
          className={`border-b px-4 py-2.5 text-xs ${
            alert.tone === 'warning'
              ? 'border-rose-300/80 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/70 text-rose-950 dark:text-rose-100'
              : 'border-sky-300/80 dark:border-sky-900/80 bg-sky-50 dark:bg-sky-950/60 text-sky-950 dark:text-sky-100'
          }`}
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <strong className="font-semibold mr-1.5">
                  {alert.targetUid ? '[Direct Message] ' : ''}
                  {alert.title}:
                </strong>
                <span>{alert.message}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissPlayerAlert(alert.id)}
              aria-label="Dismiss alert"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}

      {/* Moderator Direct Private Chat Notification Strip */}
      {showPmNotificationStrip && latestUnreadPm && (
        <div
          role="alert"
          className="border-b border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2.5 text-xs text-emerald-950 dark:text-emerald-100"
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <div className="min-w-0 truncate sm:whitespace-normal">
                <strong className="font-semibold mr-1.5">
                  Moderator PM from {latestUnreadPm.adminName}:
                </strong>
                <span>{latestUnreadPm.lastMessageText || 'Opened a private chat with you.'}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedPmChatId(latestUnreadPm.id);
                  setPmModalOpen(true);
                }}
                className="rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 py-1 text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
              >
                Open Private Chat ({totalUnreadPlayerPms})
              </button>
              <button
                type="button"
                onClick={() =>
                  setDismissedPmBannerAtMs((latestUnreadPm.updatedAtMs || Date.now()) + 1)
                }
                aria-label="Dismiss PM banner"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3-Zone Top Navigation Bar */}
      <header className="md:sticky md:top-0 md:z-30 border-b border-stone-200/80 dark:border-stone-800/80 bg-white/92 dark:bg-[#161614]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 lg:gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-Line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setAllGamesMenuOpen(false);
              handleSelectHub();
            }}
            className="flex items-center gap-2.5 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/70 rounded-lg"
          >
            <svg
              viewBox="0 0 512 512"
              fill="none"
              className="h-7 w-7 rounded-md shrink-0"
              aria-hidden="true"
            >
              <rect width="512" height="512" rx="112" fill="#1C1917" />
              <rect x="88" y="88" width="168" height="168" rx="18" fill="#2F6F4E" />
              <rect x="256" y="88" width="168" height="168" rx="18" fill="#F5F5F4" />
              <rect x="88" y="256" width="168" height="168" rx="18" fill="#F5F5F4" />
              <rect x="256" y="256" width="168" height="168" rx="18" fill="#2F6F4E" />
              <g transform="translate(256 256)">
                <circle cx="0" cy="0" r="98" fill="#1C1917" />
                <path
                  d="M-38 52h76v16h-76V52zm6-14l8-56h48l8 56h-64zm-10-80h16v14h14v-14h16v14h14v-14h16v26h-92v-26z"
                  fill="#F5F5F4"
                />
              </g>
            </svg>
            <span className="font-display text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0">
              SquareEight
            </span>
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links + More Menu */}
          <nav aria-label="Games navigation" className="hidden md:flex items-center gap-4 lg:gap-6 h-full min-w-0">
            {primaryDesktopNavItems.map((item) => {
              const active = activeGame === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAllGamesMenuOpen(false);
                    item.onClick();
                  }}
                  className={`inline-flex h-full items-center border-b-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-700 dark:border-emerald-400 text-stone-900 dark:text-stone-100 font-semibold'
                      : 'border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setAllGamesMenuOpen(false);
                handleSelectLeaderboards();
              }}
              onMouseEnter={() => prefetchGameChunk('leaderboards')}
              className={`inline-flex h-full items-center gap-1.5 border-b-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeGame === 'leaderboards'
                  ? 'border-amber-500 dark:border-amber-400 text-stone-900 dark:text-stone-100 font-semibold'
                  : 'border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Trophy
                className={`w-3.5 h-3.5 ${
                  activeGame === 'leaderboards'
                    ? 'text-amber-500'
                    : 'text-amber-600/80 dark:text-amber-400/80'
                }`}
                aria-hidden="true"
              />
              <span>Leaderboards</span>
            </button>

            <div ref={allGamesMenuRef} className="relative h-full flex items-center shrink-0">
              <button
                type="button"
                aria-expanded={allGamesMenuOpen}
                aria-haspopup="menu"
                onClick={() => setAllGamesMenuOpen((open) => !open)}
                className={`inline-flex h-full items-center gap-1 border-b-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isOverflowGameActive || allGamesMenuOpen
                    ? 'border-emerald-700 dark:border-emerald-400 text-stone-900 dark:text-stone-100 font-semibold'
                    : 'border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <span>
                  {isOverflowGameActive
                    ? overflowDesktopNavItems.find((i) => i.id === activeGame)?.label ?? 'More'
                    : 'More'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${allGamesMenuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {allGamesMenuOpen && (
                <div
                  role="menu"
                  aria-label="More SquareEight games"
                  className="absolute right-0 top-[calc(100%+4px)] w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#191916] p-2 shadow-xl z-50 animate-chess-modal"
                >
                  <div className="grid grid-cols-2 gap-1">
                    {overflowDesktopNavItems.map((item) => {
                      const active = activeGame === item.id;
                      return (
                        <button
                          key={item.id}
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            setAllGamesMenuOpen(false);
                            item.onClick();
                          }}
                          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/60 ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                              : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/80'
                          }`}
                        >
                          <span className={`shrink-0 ${active ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500 dark:text-stone-400'}`}>
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 pt-1.5 border-t border-stone-200/70 dark:border-stone-800/80">
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAllGamesMenuOpen(false);
                        handleSelectHub();
                      }}
                      className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    >
                      <span>Browse all {desktopGameNavItems.length} games</span>
                      <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Global Theme Toggle + 1 Primary Contextual Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-label={effectiveDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              title={effectiveDarkMode ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/90 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors shrink-0"
            >
              {effectiveDarkMode ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-stone-600" aria-hidden="true" />
              )}
            </button>
            {activeGame === 'chess' ? (
              activeView === 'play' && chessPlayPhase === 'setup' ? (
                <button
                  type="button"
                  onClick={() =>
                    moves.length > 0 && !gameResult
                      ? setChessPlayPhase('playing')
                      : startNewGame()
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{moves.length > 0 && !gameResult ? 'Resume Board' : 'Quick Start'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('play');
                    setChessPlayPhase('setup');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Match</span>
                </button>
              )
            ) : activeGame === 'leaderboards' || activeGame === 'ski' || activeGame === 'pool' || activeGame === 'heist' || activeGame === 'drift' || activeGame === 'brawl' || activeGame === 'striker' || activeGame === 'referee' || activeGame === 'sketch' || activeGame === 'hookshot' || activeGame === 'autobahn' || activeGame === 'batcave' || activeGame === 'blockblast' || activeGame === 'brickblitz' || activeGame === 'dinorunner' || activeGame === 'pixelpfad' || activeGame === 'metrodash' || activeGame === 'crownclash' || activeGame === 'casino' ? (
              <button
                type="button"
                onClick={handleSelectHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>All Games</span>
              </button>
            ) : !isGameDisabledForPlayer('drift') ? (
              <button
                type="button"
                onClick={handleSelectDrift}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Race Apex GT</span>
              </button>
            ) : !isGameDisabledForPlayer('chess') ? (
              <button
                type="button"
                onClick={() => handleSelectChess()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play Chess</span>
              </button>
            ) : desktopGameNavItems[0] ? (
              <button
                type="button"
                onClick={desktopGameNavItems[0].onClick}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                {desktopGameNavItems[0].icon}
                <span>{desktopGameNavItems[0].label}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Compact Single-Row Mobile Game Strip */}
        <nav
          aria-label="Mobile games navigation"
          className="md:hidden border-t border-stone-200/80 dark:border-stone-800/80 flex items-center gap-1 overflow-x-auto scroll-smooth sq8-no-scrollbar px-3 bg-stone-50/80 dark:bg-stone-900/70"
        >
          {visibleGameNavItems.map((item) => {
            const active = activeGame === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-emerald-700 dark:border-emerald-400 text-emerald-800 dark:text-emerald-300'
                    : 'border-transparent text-stone-600 dark:text-stone-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Secondary Chess Studio Sub-Navigation (when inside Chess) */}
      {activeGame === 'chess' && (
        <div className="border-b border-stone-200/80 dark:border-stone-800/80 bg-stone-50/95 dark:bg-stone-900/80">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
            <nav
              aria-label="Chess studio sections"
              className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
            >
              {chessNavItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-emerald-700 dark:border-emerald-400 text-emerald-800 dark:text-emerald-300'
                        : 'border-transparent text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.id === 'archive' && savedMatches.length > 0 && (
                      <span className="font-mono text-[10px] opacity-70 tabular-nums">
                        ({savedMatches.length})
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0 py-1">
              <div
                title={`Peak Elo: ${chessElo.peakRating} · ${chessElo.wins}W-${chessElo.draws}D-${chessElo.losses}L`}
                className="hidden sm:flex items-center gap-1.5 font-mono text-xs tabular-nums mr-1"
              >
                <span className="font-sans text-stone-500 dark:text-stone-400">
                  {getChessRankTitle(chessElo.rating)}
                </span>
                <span aria-hidden="true" className="text-stone-400">·</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {chessElo.rating} Elo
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                aria-label={soundEnabled ? 'Mute game sounds' : 'Enable game sounds'}
                title={soundEnabled ? 'Sound On' : 'Sound Off'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-stone-400" />}
              </button>

              <button
                type="button"
                onClick={handleToggleDarkMode}
                aria-label={effectiveDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                title={effectiveDarkMode ? 'Light theme' : 'Dark theme'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
              >
                {effectiveDarkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open Settings"
                title="Settings"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={toggleChessFullscreen}
                title={isChessFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2.5 py-1 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
              >
                {isChessFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Exit Full</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Fullscreen</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Game / Hub Workspace */}
      {globalArcadeConfig.maintenanceMode && !adminStatus.isAdmin ? (
        <main className="mx-auto w-full max-w-lg flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-7 text-center space-y-4 shadow-sm">
            <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold text-stone-900 dark:text-stone-100">
              SquareEight Maintenance
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              {globalArcadeConfig.maintenanceMessage || DEFAULT_ARCADE_CONFIG.maintenanceMessage}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin Sign-In</span>
              </button>
            </div>
          </div>
        </main>
      ) : (
      <main
        className={`mx-auto w-full max-w-[1200px] flex-1 ${
          activeGame === 'ski' || activeGame === 'heist' || activeGame === 'drift' || activeGame === 'striker' || activeGame === 'referee'
            ? 'px-2 py-2 sm:px-6 sm:py-6'
            : 'px-4 py-6 sm:px-6 sm:py-8'
        }`}
      >
        {activeGameBlockedForPlayer ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-7 text-center space-y-4 my-8">
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-stone-100">
              This game is temporarily offline
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              An administrator has paused access to this world for quick updates.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleSelectHub}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
              >
                Back to Arcade Hub
              </button>
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="rounded-xl border border-stone-200 dark:border-stone-700 px-4 py-2 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                Admin Sign-In
              </button>
            </div>
          </div>
        ) : (
          <>
        {activeGame === 'hub' && (
          <GamesHub
            onSelectChess={handleSelectChess}
            onSelectSki={handleSelectSki}
            onSelectPool={handleSelectPool}
            onSelectHeist={handleSelectHeist}
            onSelectDrift={handleSelectDrift}
            onSelectBrawl={handleSelectBrawl}
            onSelectStriker={handleSelectStriker}
            onSelectReferee={handleSelectReferee}
            onSelectSketch={handleSelectSketch}
            onSelectHookshot={handleSelectHookshot}
            onSelectAutobahn={handleSelectAutobahn}
            onSelectBatCave={handleSelectBatCave}
            onSelectBlockBlast={handleSelectBlockBlast}
            onSelectBrickBlitz={handleSelectBrickBlitz}
            onSelectDinoRunner={handleSelectDinoRunner}
            onSelectPixelpfad={handleSelectPixelpfad}
            onSelectMetroDash={handleSelectMetroDash}
            onSelectCrownClash={handleSelectCrownClash}
            onSelectCasino={handleSelectCasino}
            darkMode={effectiveDarkMode}
            onToggleDarkMode={handleToggleDarkMode}
            accentColor={accentColor}
            onChangeAccentColor={setAccentColor}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onOpenSettings={() => setSettingsOpen(true)}
            disabledGames={globalArcadeConfig.disabledGames}
            featuredSpotlight={globalArcadeConfig.featuredGame}
            featuredChessVariant={globalArcadeConfig.featuredChessVariant}
            featuredDriftTrackId={globalArcadeConfig.featuredDriftTrackId}
            featuredSkiMapId={globalArcadeConfig.featuredSkiMapId}
            xpMultiplier={globalArcadeConfig.xpMultiplier}
            bonusQuest={{
              enabled: globalArcadeConfig.bonusQuestEnabled,
              title: globalArcadeConfig.bonusQuestTitle,
              description: globalArcadeConfig.bonusQuestDescription,
              game: globalArcadeConfig.bonusQuestGame,
              metric: globalArcadeConfig.bonusQuestMetric,
              target: globalArcadeConfig.bonusQuestTarget,
              rewardXp: globalArcadeConfig.bonusQuestRewardXp,
            }}
            promoDrop={{
              active: globalArcadeConfig.promoActive,
              code: globalArcadeConfig.promoCode,
              rewardXp: globalArcadeConfig.promoRewardXp,
            }}
            isAdminUser={adminStatus.isAdmin}
            adminStatus={adminStatus}
            onOpenAdmin={() => setAdminModalOpen(true)}
            onOpenReport={() => setReportModalOpen(true)}
            onOpenLeaderboards={handleSelectLeaderboards}
            playerNickname={onlineNickname}
            needsNicknameSetup={!hasSavedNickname || isDefaultNickname(onlineNickname)}
            onSaveNickname={handleSaveNickname}
            onPrefetchGame={prefetchGameChunk}
          />
        )}

        {activeGame === 'leaderboards' && (
          <Suspense fallback={<ModalLoadingScreen label="Loading leaderboards…" />}>
            <LeaderboardWorkspace
              firebaseUser={firebaseUser}
              playerNickname={onlineNickname}
              chessElo={chessElo}
              lichessAccount={lichessAuth?.account ?? null}
              onElosUpdated={refreshArchiveData}
              adminStatus={adminStatus}
              disabledGames={globalArcadeConfig.disabledGames}
              canModerateLeaderboard={
                adminStatus.isAdmin && Boolean(adminStatus.permissions?.moderateUsers)
              }
              onBackToHub={handleSelectHub}
              onLaunchGame={handleLaunchArcadeGame}
              onRequestGoogleSignIn={async () => {
                try {
                  const u = await signInWithGoogle();
                  setFirebaseUser(u);
                } catch {
                  // Ignore cancelled popup
                }
              }}
            />
          </Suspense>
        )}

        {activeGame === 'ski' && (
          <Suspense fallback={<GameLoadingScreen scene="ski" />}>
            <SkiGameWorkspace
              soundEnabled={soundEnabled}
              legacyPhysics={skiLegacyPhysics}
              onToggleLegacyPhysics={() => setSkiLegacyPhysics((prev) => !prev)}
              requestedMapId={requestedSkiMapId}
              requestedStartNonce={requestedSkiNonce}
              featuredMapId={globalArcadeConfig.featuredSkiMapId}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              playerNickname={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'pool' && (
          <Suspense fallback={<GameLoadingScreen scene="pool" />}>
            <PoolGameWorkspace
              soundEnabled={soundEnabled}
              initialOnlineRoomCode={requestedPoolRoomCode}
              onClearInitialRoomCode={() => setRequestedPoolRoomCode(null)}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              publicLobbiesEnabled={globalArcadeConfig.publicLobbiesEnabled}
              guestPlayEnabled={globalArcadeConfig.guestPlayEnabled}
              multiplayerFrozen={globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin}
              activeBan={myBanRecord}
              adminNicknameOverride={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'heist' && (
          <Suspense fallback={<GameLoadingScreen scene="heist" />}>
            <HeistGameWorkspace
              soundEnabled={soundEnabled}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              playerNickname={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'drift' && (
          <Suspense fallback={<GameLoadingScreen scene="drift" />}>
            <DriftGameWorkspace
              soundEnabled={soundEnabled}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              initialDriftRoomCode={requestedDriftRoomCode}
              onClearInitialDriftRoomCode={() => setRequestedDriftRoomCode(null)}
              publicLobbiesEnabled={globalArcadeConfig.publicLobbiesEnabled}
              guestPlayEnabled={globalArcadeConfig.guestPlayEnabled}
              multiplayerFrozen={globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin}
              activeBan={myBanRecord}
              featuredTrackId={globalArcadeConfig.featuredDriftTrackId}
              adminNicknameOverride={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'brawl' && (
          <Suspense fallback={<GameLoadingScreen scene="brawl" />}>
            <BrawlGameWorkspace
              soundEnabled={soundEnabled}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              playerNickname={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'striker' && (
          <Suspense fallback={<GameLoadingScreen scene="striker" />}>
            <StrikerGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              playerNickname={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'referee' && (
          <Suspense fallback={<GameLoadingScreen scene="referee" />}>
            <RefereeGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              playerNickname={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'sketch' && (
          <Suspense fallback={<GameLoadingScreen scene="sketch" />}>
            <SketchGameWorkspace
              soundEnabled={soundEnabled}
              initialOnlineRoomCode={requestedSketchRoomCode}
              onClearInitialRoomCode={() => setRequestedSketchRoomCode(null)}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
              publicLobbiesEnabled={globalArcadeConfig.publicLobbiesEnabled}
              guestPlayEnabled={globalArcadeConfig.guestPlayEnabled}
              multiplayerFrozen={globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin}
              activeBan={myBanRecord}
              adminNicknameOverride={onlineNickname}
            />
          </Suspense>
        )}

        {activeGame === 'hookshot' && (
          <Suspense fallback={<GameLoadingScreen scene="hookshot" />}>
            <HookshotGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onStatsChange={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'autobahn' && (
          <Suspense fallback={<GameLoadingScreen scene="autobahn" />}>
            <AutobahnGameWorkspace
              onBackToHub={handleSelectHub}
              onArcadeProgressChange={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'batcave' && (
          <Suspense fallback={<GameLoadingScreen scene="batcave" />}>
            <BatCaveGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onScoreRecorded={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'blockblast' && (
          <Suspense fallback={<GameLoadingScreen scene="blockblast" />}>
            <BlockBlastGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onScoreRecorded={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'brickblitz' && (
          <Suspense fallback={<GameLoadingScreen scene="brickblitz" />}>
            <BrickBlitzGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onScoreRecorded={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'dinorunner' && (
          <Suspense fallback={<GameLoadingScreen scene="dinorunner" />}>
            <DinoRunnerGameWorkspace
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((s) => !s)}
              onBackToHub={handleSelectHub}
              onScoreRecorded={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'pixelpfad' && (
          <Suspense fallback={<GameLoadingScreen scene="pixelpfad" />}>
            <PixelpfadGameWorkspace onBackToHub={handleSelectHub} />
          </Suspense>
        )}

        {activeGame === 'metrodash' && (
          <Suspense fallback={<GameLoadingScreen scene="metrodash" />}>
            <MetroDashGameWorkspace onBackToHub={handleSelectHub} />
          </Suspense>
        )}

        {activeGame === 'crownclash' && (
          <Suspense fallback={<GameLoadingScreen scene="crownclash" />}>
            <CrownClashGameWorkspace onBackToHub={handleSelectHub} />
          </Suspense>
        )}

        {activeGame === 'casino' && (
          <Suspense fallback={<GameLoadingScreen scene="casino" />}>
            <CasinoGameWorkspace
              onBackToHub={handleSelectHub}
              onScoreRecorded={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeGame === 'chess' && (
          <div
            ref={chessFullscreenRef}
            className={
              isChessFullscreen
                ? 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-y-auto bg-stone-100 dark:bg-stone-950 p-3 sm:p-5 space-y-4'
                : ''
            }
          >
            {isChessFullscreen && (
              <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                    SquareEight Chess
                  </span>
                  <span className="hidden sm:inline font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                    · {chessElo.rating} Elo
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeView === 'play' && chessPlayPhase === 'playing' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setFlipped((f) => !f)}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 whitespace-nowrap"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Flip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setChessPlayPhase('setup')}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>New Match</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={toggleChessFullscreen}
                    className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 whitespace-nowrap"
                  >
                    <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Exit Fullscreen</span>
                  </button>
                </div>
              </div>
            )}

            <div className={isChessFullscreen ? 'mx-auto max-w-[1200px]' : ''}>
        {activeView === 'play' && chessPlayPhase === 'setup' && (
          <ChessStartScreen
            hasInProgressGame={moves.length > 0 && !gameResult}
            inProgressMovesCount={moves.length}
            inProgressSummary={
              GAME_VARIANTS.find((v) => v.id === variant)?.shortLabel ?? variant
            }
            onResumeInProgress={() => setChessPlayPhase('playing')}
            chessElo={chessElo}
            defeatedLevels={defeatedLevels}
            defeatedBots={defeatedBots}
            gameMode={gameMode}
            opponentKind={opponentKind}
            stockfishLevel={stockfishLevel}
            selectedBotId={selectedBotId}
            selectedCoachId={selectedCoachId}
            coachWarnOnBlunder={coachWarnOnBlunder}
            variant={variant}
            crazyhouseSetup={crazyhouseSetup}
            sideChoice={sideChoice}
            timeControlId={timeControlId}
            autoFlipTwoPlayer={autoFlipTwoPlayer}
            boardTheme={boardTheme}
            pieceSet={pieceSet}
            arcadeState={arcadeState}
            boardUnlockNotice={boardUnlockNotice}
            onSelectOpponentMode={(choice: SetupOpponentChoice) => {
              if (choice === 'lichess') {
                setGameMode('lichess');
              } else if (choice === 'online') {
                setGameMode('online');
              } else if (choice === 'two-player') {
                setGameMode('two-player');
              } else if (choice === 'coach') {
                setGameMode('stockfish');
                setOpponentKind('coach');
              } else if (choice === 'bot') {
                setGameMode('stockfish');
                setOpponentKind('bot');
              } else {
                setGameMode('stockfish');
                setOpponentKind('stockfish');
              }
            }}
            onSelectStockfishLevel={(lvl) => {
              setGameMode('stockfish');
              setOpponentKind('stockfish');
              setStockfishLevel(lvl);
            }}
            onSelectBotId={(botId) => {
              setGameMode('stockfish');
              setOpponentKind('bot');
              setSelectedBotId(botId);
            }}
            onSelectCoachId={(coachId) => {
              setGameMode('stockfish');
              setOpponentKind('coach');
              setSelectedCoachId(coachId);
            }}
            onToggleCoachWarnOnBlunder={() => setCoachWarnOnBlunder((v) => !v)}
            onSelectVariant={(nextVar) => setVariant(nextVar)}
            onSelectCrazyhouseSetup={(nextSetup) => setCrazyhouseSetup(nextSetup)}
            onSelectSide={(nextSide) => setSideChoice(nextSide)}
            onSelectTimeControl={(nextTc) => setTimeControlId(nextTc)}
            onToggleAutoFlipTwoPlayer={() => setAutoFlipTwoPlayer((v) => !v)}
            onSelectBoardTheme={(nextTheme) => {
              const unlocked = isItemUnlocked(arcadeState, 'chess-board', nextTheme);
              if (unlocked) {
                setBoardTheme(nextTheme);
                setBoardUnlockNotice(null);
                return;
              }
              const unlockDef = ARCADE_UNLOCKABLES.find(
                (u) => u.category === 'chess-board' && u.targetId === nextTheme
              );
              if (unlockDef) {
                const res = unlockArcadeItem(unlockDef.id);
                setArcadeState(res.state);
                if (res.ok) {
                  setBoardTheme(nextTheme);
                  setBoardUnlockNotice(`Unlocked ${unlockDef.name}!`);
                } else if (res.error) {
                  setBoardUnlockNotice(`${unlockDef.name}: ${res.error}`);
                }
              }
            }}
            onSelectPieceSet={(nextSet) => setPieceSet(nextSet)}
            onStartMatch={() => {
              setSidebarTab(
                gameMode === 'stockfish' && opponentKind === 'coach' ? 'coach' : 'moves'
              );
              startNewGame();
            }}
            authReady={authReady}
            firebaseUser={firebaseUser}
            onlineNickname={onlineNickname}
            onSaveNickname={async (name) => {
              if (!firebaseUser) return;
              const saved = await saveUserNickname(firebaseUser, name);
              setOnlineNickname(saved);
            }}
            onSignInGoogle={async () => {
              try {
                const u = await signInWithGoogle();
                setFirebaseUser(u);
              } catch (err) {
                setOnlineError(err instanceof Error ? err.message : 'Google sign-in failed');
              }
            }}
            onSignInGuest={handleSignInGuest}
            onSignOut={async () => {
              await signOutFirebase();
              setFirebaseUser(null);
              setActiveOnlineGame(null);
            }}
            activeOnlineGame={activeOnlineGame}
            pendingInviteGame={pendingInviteGame}
            openLobbyGames={openLobbyGames}
            myOnlineGames={myOnlineGames}
            rematchRoom={rematchRoom}
            onlineBusy={onlineBusy}
            onlineError={onlineError}
            onClearOnlineError={() => setOnlineError(null)}
            onCreateOnlineChallenge={handleCreateOnlineChallenge}
            onJoinOnlineByCode={handleJoinOnlineByCode}
            onAcceptOnlineChallenge={handleAcceptOnlineChallenge}
            onCancelOnlineChallenge={handleCancelOnlineChallenge}
            onOpenExistingOnlineGame={handleOpenExistingOnlineGame}
            onLeaveActiveOnlineRoom={handleLeaveActiveOnlineRoom}
            onRequestOnlineRematch={handleRequestOnlineRematch}
            onAcceptOnlineDraw={handleAcceptOnlineDraw}
            onDeclineOnlineDraw={handleDeclineOnlineDraw}
            publicLobbiesEnabled={globalArcadeConfig.publicLobbiesEnabled}
            guestPlayEnabled={globalArcadeConfig.guestPlayEnabled}
            multiplayerFrozen={globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin}
            activeBan={myBanRecord}
            featuredChessVariant={globalArcadeConfig.featuredChessVariant}
            lichessAuth={lichessAuth}
            lichessAuthBusy={lichessAuthBusy}
            lichessError={lichessError}
            canLichessPkce={canLichessPkce}
            onClearLichessError={() => setLichessError(null)}
            onStartLichessPkce={handleStartLichessPkce}
            onConnectLichessToken={handleConnectLichessToken}
            onDisconnectLichess={handleDisconnectLichess}
            onRefreshLichessLobby={handleRefreshLichessLobby}
            activeLichessGame={activeLichessGame}
            lichessOngoingGames={lichessOngoingGames}
            lichessChallenges={lichessChallenges}
            isLichessSeeking={isLichessSeeking}
            lichessSeekWaitSec={lichessSeekWaitSec}
            lichessBusy={lichessBusy}
            lichessMyColor={lichessMyColor}
            onStartLichessSeek={handleStartLichessSeek}
            onCancelLichessSeek={handleCancelLichessSeek}
            onChallengeLichessUser={handleChallengeLichessUser}
            onChallengeLichessAi={handleChallengeLichessAi}
            onAcceptLichessChallenge={handleAcceptLichessChallenge}
            onDeclineLichessChallenge={handleDeclineLichessChallenge}
            onCancelLichessChallenge={handleCancelLichessChallenge}
            onOpenLichessGame={handleOpenLichessGame}
            onLeaveActiveLichessGame={handleLeaveActiveLichessGame}
            onAcceptLichessDraw={handleOfferLichessDraw}
            onDeclineLichessDraw={handleDeclineLichessDraw}
            onClaimLichessVictory={handleClaimLichessVictory}
          />
        )}

        {activeView === 'play' && chessPlayPhase === 'playing' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
            {/* Left Column: Board & Player Bars */}
            <div className="flex flex-col items-center">
              <div
                className={`w-full space-y-2.5 ${
                  isChessFullscreen
                    ? 'max-w-[min(78vh,740px)]'
                    : 'max-w-[580px] lg:max-w-[min(600px,calc(100vh-220px))]'
                }`}
              >
                {/* Top Player Bar */}
                <PlayerBar
                  color={topColor}
                  label={getPlayerLabel(topColor)}
                  subtitle={getPlayerSubtitle(topColor)}
                  rating={getPlayerElo(topColor)}
                  ratingDelta={getPlayerEloDelta(topColor)}
                  capturedPieces={
                    topColor === 'w'
                      ? materialStats.capturedByWhite
                      : materialStats.capturedByBlack
                  }
                  materialLead={
                    topColor === 'w' ? materialStats.whiteLead : materialStats.blackLead
                  }
                  isTurn={turn === topColor}
                  isThinking={
                    gameMode === 'stockfish' && topColor !== humanColor && isEngineThinking
                  }
                  isCheck={isCheck && turn === topColor}
                  isGameOver={Boolean(gameResult)}
                  timeRemainingMs={
                    gameMode === 'lichess'
                      ? activeLichessGame && activeLichessGame.clockInitialMs > 0
                        ? clocksMs[topColor]
                        : null
                      : currentTimeControl.id !== 'none'
                        ? clocksMs[topColor]
                        : null
                  }
                  pieceSet={pieceSet}
                  variantBadge={getVariantPlayerBadge(topColor)}
                  staffBadge={getPlayerStaffBadge(topColor)}
                />

                {variant === 'crazyhouse' && crazyhouseState && (
                  <CrazyhousePocketBar
                    color={topColor}
                    pocket={crazyhouseState[topColor]}
                    pieceSet={pieceSet}
                    canInteract={canInteractWithBoard}
                    isTurn={turn === topColor}
                    selectedDropPiece={turn === topColor ? selectedDropPiece : null}
                    hintDropPiece={turn === topColor ? hintDrop?.piece ?? null : null}
                    onSelectDropPiece={(piece) => {
                      setSelectedDropPiece(piece);
                      if (piece) playChessSound('select', soundEnabled);
                    }}
                  />
                )}

                {/* Board + Live Advantage Bar */}
                <div className="flex items-stretch gap-2">
                  {currentDisplayedEval && (
                    <EvalBar evaluation={currentDisplayedEval} flipped={flipped} />
                  )}
                  <div className="flex-1 min-w-0">
                    <ChessBoard
                      fen={effectiveDisplayFen}
                      flipped={flipped}
                      canInteract={canInteractWithBoard}
                      activeTurn={effectiveTurn}
                      humanColor={humanColor}
                      lastMove={displayLastMove}
                      checkedKingSquare={checkedKingSquare}
                      theme={boardTheme}
                      pieceSet={pieceSet}
                      soundEnabled={soundEnabled}
                      pendingPromotion={pendingPromotion}
                      onAttemptMove={handleAttemptMove}
                      onSelectPromotion={handleSelectPromotion}
                      onCancelPromotion={handleCancelPromotion}
                      isReviewingHistory={isReviewingHistory}
                      onJumpToLive={() => handleSelectHistoryPly(null)}
                      bestMoveArrow={bestMoveArrow}
                      hintArrow={hintArrow ?? coachHintArrow}
                      moveMarker={currentMoveMarker}
                      allowPremove={allowPremove}
                      premove={premove}
                      onSetPremove={setPremove}
                      arrows={arrows}
                      highlights={highlights}
                      onToggleArrow={handleToggleArrow}
                      onToggleHighlight={handleToggleHighlight}
                      onClearAnnotations={handleClearAnnotations}
                      boardToolMode={boardToolMode}
                      annotationColor={annotationColor}
                      isPlanningMode={isPlanningMode}
                      variant={variant}
                      fogVisibleSquares={isPlanningMode ? null : fogVisibleSquares}
                      selectedDropPiece={isPlanningMode ? null : selectedDropPiece}
                      legalDropSquares={isPlanningMode ? null : legalDropSquares}
                      onDropPiece={(piece, to) => executeCrazyhouseDrop(piece, to)}
                      onCancelDrop={() => setSelectedDropPiece(null)}
                      hintDropSquare={isPlanningMode ? null : hintDrop?.to ?? null}
                      brilliantEdit={brilliantEdit}
                      onDismissBrilliantEdit={dismissBrilliantEdit}
                      animationSpeed={animationSpeed}
                      victoryFx={(arcadeState.equippedVictoryFx as VictoryCelebrationFx) ?? 'confetti'}
                    />
                  </div>
                </div>

                {variant === 'crazyhouse' && crazyhouseState && (
                  <CrazyhousePocketBar
                    color={bottomColor}
                    pocket={crazyhouseState[bottomColor]}
                    pieceSet={pieceSet}
                    canInteract={canInteractWithBoard}
                    isTurn={turn === bottomColor}
                    selectedDropPiece={turn === bottomColor ? selectedDropPiece : null}
                    hintDropPiece={turn === bottomColor ? hintDrop?.piece ?? null : null}
                    onSelectDropPiece={(piece) => {
                      setSelectedDropPiece(piece);
                      if (piece) playChessSound('select', soundEnabled);
                    }}
                  />
                )}

                {/* Bottom Player Bar */}
                <PlayerBar
                  color={bottomColor}
                  label={getPlayerLabel(bottomColor)}
                  subtitle={getPlayerSubtitle(bottomColor)}
                  rating={getPlayerElo(bottomColor)}
                  ratingDelta={getPlayerEloDelta(bottomColor)}
                  capturedPieces={
                    bottomColor === 'w'
                      ? materialStats.capturedByWhite
                      : materialStats.capturedByBlack
                  }
                  materialLead={
                    bottomColor === 'w' ? materialStats.whiteLead : materialStats.blackLead
                  }
                  isTurn={turn === bottomColor}
                  isThinking={
                    gameMode === 'stockfish' && bottomColor !== humanColor && isEngineThinking
                  }
                  isCheck={isCheck && turn === bottomColor}
                  isGameOver={Boolean(gameResult)}
                  timeRemainingMs={
                    gameMode === 'lichess'
                      ? activeLichessGame && activeLichessGame.clockInitialMs > 0
                        ? clocksMs[bottomColor]
                        : null
                      : currentTimeControl.id !== 'none'
                        ? clocksMs[bottomColor]
                        : null
                  }
                  pieceSet={pieceSet}
                  variantBadge={getVariantPlayerBadge(bottomColor)}
                  staffBadge={getPlayerStaffBadge(bottomColor)}
                />

                {/* Live Opening & Annotation Status Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white/90 dark:bg-stone-900/90 px-3 py-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0 text-stone-700 dark:text-stone-300">
                    <BookOpen
                      className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                    {variantNote || variant !== 'standard' ? (
                      <span className="truncate">
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {GAME_VARIANTS.find((v) => v.id === variant)?.label ?? 'Custom'}
                        </span>
                        {variantNote && (
                          <span className="ml-1.5 font-mono text-stone-500 dark:text-stone-400">
                            · {variantNote}
                          </span>
                        )}
                      </span>
                    ) : openingInfo ? (
                      <span className="truncate">
                        <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                          {openingInfo.eco}
                        </span>
                        <span className="mx-1.5 text-stone-400">·</span>
                        <span>{openingInfo.name}</span>
                      </span>
                    ) : moves.length > 0 && moves.length <= 10 ? (
                      <button
                        type="button"
                        onClick={() => setSidebarTab('coach')}
                        className="text-amber-700 dark:text-amber-400 font-medium truncate hover:underline text-left"
                      >
                        Off main book theory · Open Coach tab to drill classic lines
                      </button>
                    ) : (
                      <span className="text-stone-500 dark:text-stone-400 truncate">
                        Standard Opening · Play a move to detect ECO line
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {premove && (
                      <button
                        type="button"
                        onClick={() => setPremove(null)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        <span>
                          Premove {premove.from}→{premove.to}
                        </span>
                        <X className="w-3 h-3" />
                      </button>
                    )}

                    {(arrows.length > 0 || highlights.length > 0) && (
                      <button
                        type="button"
                        onClick={handleClearAnnotations}
                        className="text-[11px] font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 underline"
                      >
                        Clear marks
                      </button>
                    )}

                    {!premove && arrows.length === 0 && highlights.length === 0 && (
                      <span className="hidden sm:inline text-[10px] text-stone-400 dark:text-stone-500">
                        Right-click or Draw mode: arrows
                      </span>
                    )}
                  </div>
                </div>

                {/* Mobile Touch Tools + Interactive Planning Mode Bar */}
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setBoardToolMode('move')}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap touch-none ${
                          boardToolMode === 'move'
                            ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        <Move className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Move</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setBoardToolMode((m) => (m === 'arrow' ? 'move' : 'arrow'))
                        }
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap touch-none ${
                          boardToolMode === 'arrow'
                            ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Draw Arrows</span>
                      </button>

                      {boardToolMode === 'arrow' && (
                        <div className="flex items-center gap-1.5 pl-1">
                          {(
                            [
                              ['emerald', '#10B981'],
                              ['red', '#EF4444'],
                              ['amber', '#F59E0B'],
                              ['sky', '#0EA5E9'],
                            ] as [BoardAnnotationColor, string][]
                          ).map(([colKey, hex]) => (
                            <button
                              key={colKey}
                              type="button"
                              onClick={() => setAnnotationColor(colKey)}
                              aria-label={`Select ${colKey} arrow color`}
                              className={`h-11 w-11 sm:h-9 sm:w-9 rounded-lg border-2 flex items-center justify-center transition-transform touch-none ${
                                annotationColor === colKey
                                  ? 'border-stone-900 dark:border-white scale-105'
                                  : 'border-transparent opacity-70 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                          {(arrows.length > 0 || highlights.length > 0) && (
                            <button
                              type="button"
                              onClick={handleClearAnnotations}
                              title="Clear all arrows and highlights"
                              aria-label="Clear arrows"
                              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 touch-none"
                            >
                              <Eraser className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canShowEvalBar && (
                        <button
                          type="button"
                          onClick={() => setShowEvalBar((v) => !v)}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap touch-none ${
                            showEvalBar
                              ? 'border-emerald-600/50 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                              : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                          }`}
                          title="Toggle Live Advantage Bar"
                        >
                          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            {showEvalBar && currentDisplayedEval
                              ? formatEvalLabel(currentDisplayedEval)
                              : 'Eval Bar'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={gameMode === 'lichess' && !gameResult}
                        onClick={() =>
                          isPlanningMode ? exitPlanningMode() : enterPlanningMode()
                        }
                        title={
                          gameMode === 'lichess' && !gameResult
                            ? 'Locked during live Lichess games for Fair Play'
                            : 'Explore variations on the board'
                        }
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap touch-none disabled:opacity-40 disabled:pointer-events-none ${
                          isPlanningMode
                            ? 'border-amber-600 bg-amber-600 text-white hover:bg-amber-500'
                            : 'border-amber-500/45 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-950/50'
                        }`}
                      >
                        <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isPlanningMode ? 'Exit Plan' : 'Plan Line'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Interactive Planning Line Explorer */}
                  {isPlanningMode && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 p-2.5 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                          <GitBranch className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Planning Sandbox · {planningAnchorLabel}</span>
                          <span className="font-mono text-[11px] font-normal text-amber-700 dark:text-amber-300">
                            ({effectiveTurn === 'w' ? 'White' : 'Black'} to move)
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPlanningIndex((idx) => Math.max(-1, idx - 1))}
                            disabled={planningIndex < 0}
                            aria-label="Step back in planned line"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-100 disabled:opacity-40 touch-none"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPlanningIndex((idx) =>
                                Math.min(planningMoves.length - 1, idx + 1)
                              )
                            }
                            disabled={planningIndex >= planningMoves.length - 1}
                            aria-label="Step forward in planned line"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-100 disabled:opacity-40 touch-none"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={resetPlanningLine}
                            disabled={planningMoves.length === 0}
                            className="inline-flex h-11 items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 px-3 text-[11px] font-semibold text-stone-700 dark:text-stone-200 disabled:opacity-40 whitespace-nowrap touch-none"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset</span>
                          </button>
                          <button
                            type="button"
                            onClick={exitPlanningMode}
                            className="inline-flex h-11 items-center gap-1 rounded-lg bg-stone-900 dark:bg-stone-100 px-3 text-[11px] font-semibold text-white dark:text-stone-950 whitespace-nowrap touch-none"
                          >
                            <X className="w-3 h-3" />
                            <span>Back</span>
                          </button>
                        </div>
                      </div>

                      {planningMoves.length === 0 ? (
                        <p className="text-[11px] text-amber-800/85 dark:text-amber-300/85">
                          Play moves for both White and Black directly on the board to test lines without affecting the match.
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                          {planningMoves.map((pm, idx) => (
                            <button
                              key={`${pm.ply}-${pm.lan}-${idx}`}
                              type="button"
                              onClick={() => setPlanningIndex(idx)}
                              className={`rounded px-2 py-1 transition-colors touch-none ${
                                planningIndex === idx
                                  ? 'bg-amber-600 text-white font-bold'
                                  : 'bg-white/80 dark:bg-stone-900/80 text-stone-800 dark:text-stone-200 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                              }`}
                            >
                              {pm.color === 'w' ? `${Math.ceil(pm.ply / 2)}.` : `${Math.ceil(pm.ply / 2)}...`}{' '}
                              {pm.san}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Engine Error Banner (if any) */}
                {engineError && (
                  <div
                    role="alert"
                    className="flex items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200"
                  >
                    <span>Engine notice: {engineError}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEngineError(null);
                          stockfishService.terminate();
                          setRetryEngineTurnNonce((n) => n + 1);
                        }}
                        className="font-semibold underline whitespace-nowrap"
                      >
                        Retry Move
                      </button>
                      <button
                        type="button"
                        onClick={() => startNewGame()}
                        className="font-semibold underline whitespace-nowrap"
                      >
                        Restart
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Unified Tabbed Play Studio */}
            <aside className="space-y-3">
              {(gameMode === 'online' || pendingInviteGame) && (
                <OnlineChessPanel
                  authReady={authReady}
                  user={firebaseUser}
                  nickname={onlineNickname}
                  onSaveNickname={async (name) => {
                    if (!firebaseUser) return;
                    const saved = await saveUserNickname(firebaseUser, name);
                    setOnlineNickname(saved);
                  }}
                  onSignIn={async () => {
                    try {
                      const u = await signInWithGoogle();
                      setFirebaseUser(u);
                    } catch (err) {
                      setOnlineError(err instanceof Error ? err.message : 'Google sign-in failed');
                    }
                  }}
                  onSignInGuest={handleSignInGuest}
                  onSignOut={async () => {
                    await signOutFirebase();
                    setFirebaseUser(null);
                    setActiveOnlineGame(null);
                  }}
                  activeGame={activeOnlineGame}
                  pendingInviteGame={pendingInviteGame}
                  openLobbyGames={openLobbyGames}
                  myOnlineGames={myOnlineGames}
                  variant={variant}
                  crazyhouseSetup={crazyhouseSetup}
                  timeControlId={timeControlId}
                  sideChoice={sideChoice}
                  isBusy={onlineBusy}
                  errorMsg={onlineError}
                  onClearError={() => setOnlineError(null)}
                  onCreateChallenge={handleCreateOnlineChallenge}
                  onJoinByCode={handleJoinOnlineByCode}
                  onAcceptChallenge={handleAcceptOnlineChallenge}
                  onCancelChallenge={handleCancelOnlineChallenge}
                  onOpenExistingGame={handleOpenExistingOnlineGame}
                  onLeaveActiveRoom={handleLeaveActiveOnlineRoom}
                  onRequestRematch={handleRequestOnlineRematch}
                  rematchRoom={rematchRoom}
                  onAcceptDrawOffer={handleAcceptOnlineDraw}
                  onDeclineDrawOffer={handleDeclineOnlineDraw}
                  syncStatus={onlineSyncStatus}
                  onSyncNow={() => void handleSyncOnlineRoomNow(false)}
                  publicLobbiesEnabled={globalArcadeConfig.publicLobbiesEnabled}
                  guestPlayEnabled={globalArcadeConfig.guestPlayEnabled}
                  multiplayerFrozen={globalArcadeConfig.multiplayerFrozen && !adminStatus.isAdmin}
                  activeBan={myBanRecord}
                />
              )}
              {gameMode === 'lichess' && (
                <LichessPanel
                  compactInSidebar
                  auth={lichessAuth}
                  authBusy={lichessAuthBusy}
                  errorMsg={lichessError}
                  canPkceLogin={canLichessPkce}
                  onClearError={() => setLichessError(null)}
                  onStartPkceLogin={handleStartLichessPkce}
                  onConnectToken={handleConnectLichessToken}
                  onDisconnect={handleDisconnectLichess}
                  onRefreshLobby={handleRefreshLichessLobby}
                  activeGame={activeLichessGame}
                  ongoingGames={lichessOngoingGames}
                  challenges={lichessChallenges}
                  isSeeking={isLichessSeeking}
                  seekWaitSec={lichessSeekWaitSec}
                  busy={lichessBusy}
                  myColor={lichessMyColor}
                  onStartSeek={handleStartLichessSeek}
                  onCancelSeek={handleCancelLichessSeek}
                  onChallengeUser={handleChallengeLichessUser}
                  onChallengeAi={handleChallengeLichessAi}
                  onAcceptChallenge={handleAcceptLichessChallenge}
                  onDeclineChallenge={handleDeclineLichessChallenge}
                  onCancelChallenge={handleCancelLichessChallenge}
                  onOpenGame={handleOpenLichessGame}
                  onLeaveActiveGame={handleLeaveActiveLichessGame}
                  onAcceptDraw={handleOfferLichessDraw}
                  onDeclineDraw={handleDeclineLichessDraw}
                  onClaimVictory={handleClaimLichessVictory}
                />
              )}
              {/* Post-Game Summary Card */}
              {gameResult && (
                <section
                  aria-live="polite"
                  className="rounded-xl border border-emerald-700/35 dark:border-emerald-500/40 bg-white dark:bg-stone-900 p-4 shadow-sm animate-chess-modal space-y-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Game Complete
                    </div>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                      {gameResult.headline}
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-400">
                      {gameResult.detail}
                    </p>
                  </div>

                  {lastMatchEloDelta && (
                    <div className="flex items-center justify-between rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-800/50 px-3 py-2 text-xs">
                      <span className="text-stone-600 dark:text-stone-300 font-medium">
                        Chess Elo ({getChessRankTitle(lastMatchEloDelta.nextRating)})
                      </span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="font-bold text-stone-900 dark:text-stone-100">
                          {lastMatchEloDelta.nextRating}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            lastMatchEloDelta.delta > 0
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                              : lastMatchEloDelta.delta < 0
                                ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                                : 'bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {lastMatchEloDelta.delta > 0
                            ? `+${lastMatchEloDelta.delta}`
                            : lastMatchEloDelta.delta === 0
                              ? '±0'
                              : lastMatchEloDelta.delta}
                        </span>
                      </div>
                    </div>
                  )}

                  {analysisResult && !isAnalyzing && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            Performance:
                          </span>
                          <span className="font-mono font-extrabold text-stone-900 dark:text-stone-100 text-sm">
                            ~{analysisResult[humanColor === 'w' ? 'white' : 'black'].estimatedElo} Elo
                          </span>
                          <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            ({analysisResult[humanColor === 'w' ? 'white' : 'black'].performanceTitle})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarTab('analysis');
                            handleSelectHistoryPly(moves.length > 0 ? 0 : null);
                          }}
                          className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                        >
                          Full Review →
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-300 pt-1 border-t border-emerald-200/60 dark:border-emerald-900/40">
                        <span>
                          White: <strong>{analysisResult.white.accuracy.toFixed(1)}%</strong> (~{analysisResult.white.estimatedElo})
                        </span>
                        <span>
                          Black: <strong>{analysisResult.black.accuracy.toFixed(1)}%</strong> (~{analysisResult.black.estimatedElo})
                        </span>
                      </div>
                    </div>
                  )}

                  <div
                    className={`grid gap-2 ${
                      moves.length > 0 &&
                      variant !== 'crazyhouse' &&
                      variant !== 'bomb' &&
                      !analysisResult &&
                      !isAnalyzing
                        ? 'grid-cols-2'
                        : 'grid-cols-1'
                    }`}
                  >
                    {moves.length > 0 &&
                      variant !== 'crazyhouse' &&
                      variant !== 'bomb' &&
                      !analysisResult &&
                      !isAnalyzing && (
                        <button
                          type="button"
                          onClick={handleStartAnalysis}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700/40 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/40 py-2 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap"
                        >
                          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Analyze Match</span>
                        </button>
                      )}
                    {gameMode === 'lichess' ? (
                      <button
                        type="button"
                        onClick={() => setChessPlayPhase('setup')}
                        className="w-full rounded-lg bg-emerald-700 py-2 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
                      >
                        Lichess Lobby
                      </button>
                    ) : gameMode === 'online' && activeOnlineGame ? (
                      <button
                        type="button"
                        disabled={onlineBusy}
                        onClick={() => void handleRequestOnlineRematch()}
                        className="w-full rounded-lg bg-emerald-700 py-2 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        {rematchRoom && rematchRoom.hostUid !== firebaseUser?.uid && rematchRoom.status === 'open'
                          ? 'Accept Rematch'
                          : rematchRoom && rematchRoom.hostUid === firebaseUser?.uid
                            ? `Waiting (${rematchRoom.id})…`
                            : 'Rematch'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startNewGame()}
                        className="w-full rounded-lg bg-emerald-700 py-2 px-3 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
                      >
                        Play Again
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* Compact Match Context Strip */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {gameMode === 'lichess' && activeLichessGame
                      ? `Lichess · ${activeLichessGame.variantName}`
                      : GAME_VARIANTS.find((v) => v.id === variant)?.label ?? variant}
                  </div>
                  <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {gameMode === 'two-player'
                      ? 'Pass & Play'
                      : gameMode === 'online'
                        ? `Online 1v1${activeOnlineGame ? ` · ${activeOnlineGame.id}` : ''}`
                        : gameMode === 'lichess'
                          ? activeLichessGame
                            ? `${activeLichessGame.rated ? 'Rated' : 'Casual'} · ${
                                activeLichessGame.clockInitialMs > 0
                                  ? `${Math.round(activeLichessGame.clockInitialMs / 60000)}+${Math.round(
                                      activeLichessGame.clockIncrementMs / 1000
                                    )}`
                                  : 'Untimed'
                              }`
                            : 'Lichess Live'
                          : opponentKind === 'bot'
                            ? currentBot.name
                            : `Stockfish ${currentLevelConfig.name}`}{' '}
                    {gameMode !== 'lichess' && `· ${currentTimeControl.shortLabel}`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setChessPlayPhase('setup')}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap"
                  >
                    <Sliders className="w-3 h-3" aria-hidden="true" />
                    <span>Setup</span>
                  </button>
                  {gameMode === 'online' && activeOnlineGame ? (
                    <button
                      type="button"
                      onClick={() => void handleSyncOnlineRoomNow(false)}
                      title="Force sync board from server"
                      aria-label="Sync online board"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${onlineSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  ) : gameMode === 'lichess' ? (
                    <button
                      type="button"
                      onClick={() => void handleRefreshLichessLobby()}
                      title="Refresh Lichess status"
                      aria-label="Refresh Lichess status"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${lichessBusy ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      title="Restart current match"
                      aria-label="Restart current match"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Actions Bar */}
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2 space-y-1.5">
                {gameMode === 'lichess' ? (
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleOfferLichessDraw()}
                      disabled={
                        !activeLichessGame ||
                        (activeLichessGame.status !== 'started' &&
                          activeLichessGame.status !== 'created') ||
                        moves.length < 2
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Draw</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setChessPlayPhase('setup')}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors whitespace-nowrap"
                    >
                      <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lobby</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      title="Flip board (F)"
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Flip</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResign}
                      disabled={
                        Boolean(gameResult) ||
                        !activeLichessGame ||
                        (activeLichessGame.status !== 'started' &&
                          activeLichessGame.status !== 'created')
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{moves.length < 2 ? 'Abort' : 'Resign'}</span>
                    </button>
                  </div>
                ) : gameMode === 'online' ? (
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleOfferOnlineDraw()}
                      disabled={!activeOnlineGame || activeOnlineGame.status !== 'active'}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {activeOnlineGame &&
                        firebaseUser &&
                        activeOnlineGame.drawOfferBy ===
                          (activeOnlineGame.whiteUid === firebaseUser.uid ? 'w' : 'b')
                          ? 'Cancel'
                          : 'Draw'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSyncOnlineRoomNow(false)}
                      disabled={!activeOnlineGame || onlineSyncStatus === 'syncing'}
                      title="Force sync board from server"
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${onlineSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Sync</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      title="Flip board (F)"
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Flip</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResign}
                      disabled={Boolean(gameResult) || !activeOnlineGame || activeOnlineGame.status !== 'active'}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resign</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        disabled={!canRequestHint}
                        title={
                          hintsRemaining !== null
                            ? `${hintsRemaining} engine hints left this game`
                            : 'Suggest best move'
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                      >
                        {isFetchingHint ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {hintsRemaining !== null ? `Hint (${hintsRemaining})` : 'Hint'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={!canUndo}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                      >
                        <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Undo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFlipped((f) => !f)}
                        title="Flip board (F)"
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Flip</span>
                      </button>

                      {gameMode === 'two-player' ? (
                        <button
                          type="button"
                          onClick={handleMutualDraw}
                          disabled={Boolean(gameResult)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                        >
                          <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Draw</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResign}
                          disabled={Boolean(gameResult) || moves.length === 0}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-2 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Resign</span>
                        </button>
                      )}
                    </div>

                    {gameMode === 'two-player' && (
                      <button
                        type="button"
                        onClick={handleResign}
                        disabled={Boolean(gameResult) || moves.length === 0}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/80 px-3 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <Flag className="w-3 h-3" aria-hidden="true" />
                        <span>Resign ({turn === 'w' ? 'White' : 'Black'})</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Clean Studio Switcher */}
              <div
                className={`grid gap-1 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-1 ${
                  (gameMode === 'online' && activeOnlineGame) ||
                  (gameMode === 'lichess' && activeLichessGame)
                    ? 'grid-cols-4'
                    : 'grid-cols-3'
                }`}
              >
                {(
                  [
                    {
                      id: 'moves',
                      label: moves.length > 0 ? `Moves (${moves.length})` : 'Moves',
                    },
                    ...((gameMode === 'online' && activeOnlineGame) ||
                    (gameMode === 'lichess' && activeLichessGame)
                      ? [
                          {
                            id: 'chat' as SidebarTab,
                            label: unreadChatCount > 0 ? `Chat (${unreadChatCount})` : 'Chat',
                          },
                        ]
                      : []),
                    {
                      id: 'coach',
                      label:
                        gameMode === 'stockfish' && opponentKind === 'coach'
                          ? `Coach (${coachFeed.length})`
                          : activeCoachLine
                            ? 'Coach •'
                            : 'Coach',
                    },
                    {
                      id: 'analysis',
                      label: isAnalyzing
                        ? `${analysisProgress.completed}/${analysisProgress.total}`
                        : analysisResult
                          ? 'Review ✓'
                          : 'Analysis',
                    },
                  ] as { id: SidebarTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSidebarTab(tab.id)}
                    className={`rounded-lg py-2 px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                      sidebarTab === tab.id
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : tab.id === 'chat' && unreadChatCount > 0
                          ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                          : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Online / Lichess Match Chat */}
              {sidebarTab === 'chat' && gameMode === 'online' && activeOnlineGame && (
                <OnlineChessChatPanel
                  game={activeOnlineGame}
                  user={firebaseUser}
                  nickname={onlineNickname}
                  messages={onlineChatMessages}
                />
              )}
              {sidebarTab === 'chat' && gameMode === 'lichess' && activeLichessGame && (
                <LichessChatPanel
                  gameId={activeLichessGame.gameId}
                  myUsername={lichessAuth?.account.username ?? ''}
                  messages={lichessChatMessages}
                  disabled={
                    activeLichessGame.status !== 'started' &&
                    activeLichessGame.status !== 'created'
                  }
                  onSendMessage={handleSendLichessChat}
                />
              )}

              {/* Live Sparring Coach OR Opening Explorer Coach (Fair-Play Guarded on Lichess) */}
              {sidebarTab === 'coach' &&
                (gameMode === 'lichess' && !gameResult ? (
                  <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 p-4 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      <span>Coach Locked for Fair Play</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Live Coach, Opening Theory arrows, Hints, and Engine Eval are disabled while your Lichess game is in progress. Once the match ends, Stockfish Analysis unlocks automatically!
                    </p>
                  </div>
                ) : gameMode === 'stockfish' && opponentKind === 'coach' ? (
                  <div className="space-y-3">
                    {coachPausedForBlunderPly !== null && (
                      <div className="rounded-xl border border-red-400/70 dark:border-red-700 bg-red-50/90 dark:bg-red-950/50 p-3.5 space-y-2.5">
                        <div className="text-xs font-bold text-red-900 dark:text-red-200">
                          Blunder Guard paused {currentCoach.name}’s reply
                        </div>
                        <p className="text-[11px] text-red-800 dark:text-red-300 leading-relaxed">
                          Your last move ran into tactical trouble. Rewind to fix it cleanly, or let Coach respond anyway.
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleRetryCoachMove(Math.max(0, coachPausedForBlunderPly - 1))
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3 py-1.5 text-xs font-semibold hover:opacity-90"
                          >
                            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Retry Move</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBlunderBypassPly(coachPausedForBlunderPly);
                              setCoachPausedForBlunderPly(null);
                            }}
                            className="rounded-lg border border-red-400/60 dark:border-red-700 px-3 py-1.5 text-xs font-semibold text-red-900 dark:text-red-200 hover:bg-red-100/80 dark:hover:bg-red-900/40"
                          >
                            Continue Anyway
                          </button>
                        </div>
                      </div>
                    )}

                    <LiveCoachPanel
                      coach={currentCoach}
                      comments={coachFeed}
                      isEvaluatingMove={isCoachEvaluating}
                      isFetchingPlan={isCoachFetchingPlan}
                      warnOnBlunder={coachWarnOnBlunder}
                      canAskPlan={
                        !gameResult &&
                        turn === humanColor &&
                        variant !== 'crazyhouse' &&
                        variant !== 'bomb'
                      }
                      canUndoToPly={variant !== 'crazyhouse' && variant !== 'bomb'}
                      openingName={openingInfo?.name}
                      onToggleWarnOnBlunder={() => setCoachWarnOnBlunder((v) => !v)}
                      onAskPositionPlan={() => void handleAskCoachPlan()}
                      onShowBestMoveArrow={(bestLan) => {
                        if (bestLan.length >= 4) {
                          setCoachPlanArrow({
                            from: bestLan.slice(0, 2),
                            to: bestLan.slice(2, 4),
                          });
                        }
                      }}
                      onRetryFromPly={handleRetryCoachMove}
                      onChangeCoachSetup={() => setChessPlayPhase('setup')}
                    />
                  </div>
                ) : (
                  <OpeningCoachPanel
                    activeLineId={activeCoachLineId}
                    moves={moves}
                    turn={turn}
                    humanColor={humanColor}
                    coachAutoReply={coachAutoReply}
                    coachShowArrow={coachShowArrow}
                    coachDeviatedAtPly={coachDeviatedAtPly}
                    onSelectLine={handleSelectCoachLine}
                    onExitCoach={() => {
                      setActiveCoachLineId(null);
                      setCoachDeviatedAtPly(null);
                    }}
                    onResetLine={() => {
                      if (activeCoachLine) handleSelectCoachLine(activeCoachLine);
                    }}
                    onUndoDeviation={() => {
                      if (gameResult) return;
                      if (coachDeviatedAtPly !== null && moves.length > coachDeviatedAtPly) {
                        const trimmed = moves.slice(0, coachDeviatedAtPly);
                        const replay = new Chess(startFen || INITIAL_FEN);
                        for (const m of trimmed) {
                          try {
                            replay.move(m.lan);
                          } catch {
                            break;
                          }
                        }
                        chessRef.current = replay;
                        setMoves(trimmed);
                        syncFromChess(undefined, trimmed);
                        setCoachDeviatedAtPly(null);
                        playChessSound('move', soundEnabled);
                      } else {
                        handleUndo();
                      }
                    }}
                    onToggleAutoReply={() => setCoachAutoReply((v) => !v)}
                    onToggleShowArrow={() => setCoachShowArrow((v) => !v)}
                    onPlayNextBookMove={() => {
                      if (!activeCoachLine || isCoachDeviated || turn !== humanColor || gameResult) return;
                      const step = activeCoachLine.steps[coachMatchedCount];
                      if (step && step.lan.length >= 4) {
                        executeMove(
                          step.lan.slice(0, 2) as Square,
                          step.lan.slice(2, 4) as Square
                        );
                      }
                    }}
                  />
                ))}

              {/* Moves & SAN Entry */}
              {sidebarTab === 'moves' && (
                <div className="space-y-3">
                  <MoveHistoryPanel
                    moves={moves}
                    viewIndex={viewIndex}
                    onSelectPly={handleSelectHistoryPly}
                    pgn={pgnString}
                    fen={displayFen}
                    analysis={analysisResult}
                    canEnterSan={canInteractWithBoard}
                    onSubmitSanMove={handleSubmitSanMove}
                  />

                  {moves.length > 0 &&
                    variant !== 'crazyhouse' &&
                    variant !== 'bomb' &&
                    !(gameMode === 'lichess' && !gameResult) &&
                    !analysisResult &&
                    !isAnalyzing && (
                      <button
                        type="button"
                        onClick={handleStartAnalysis}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 py-2.5 px-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 transition-colors"
                      >
                        <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Run Stockfish Match Analysis</span>
                      </button>
                    )}
                </div>
              )}

              {/* Stockfish Match Analysis */}
              {sidebarTab === 'analysis' &&
                (gameMode === 'lichess' && !gameResult ? (
                  <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 p-4 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      <span>Match Analysis Unlocks After Game</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Stockfish Match Analysis is disabled while your Lichess game is live to comply with Lichess Fair-Play rules. Check back as soon as the game finishes!
                    </p>
                  </div>
                ) : (
                  <MatchAnalysisPanel
                    hasMoves={moves.length > 0}
                    isAnalyzing={isAnalyzing}
                    progress={analysisProgress}
                    analysis={analysisResult}
                    error={analysisError}
                    inspectedPlyIndex={viewIndex}
                    totalMoves={moves.length}
                    humanColor={humanColor}
                    onStartAnalysis={handleStartAnalysis}
                    onCancelAnalysis={handleCancelAnalysis}
                    onSelectPly={handleSelectHistoryPly}
                    onExploreInPlanningMode={(plyIdx) => enterPlanningMode(plyIdx)}
                    onRetryFromPly={
                      variant !== 'crazyhouse' && variant !== 'bomb'
                        ? handleRetryFromAnalysisPly
                        : undefined
                    }
                  />
                ))}
            </aside>
          </div>
        )}

        {activeView === 'puzzles' && (
          <Suspense fallback={<GameLoadingScreen scene="puzzles" />}>
            <PuzzlesWorkspace
              boardTheme={boardTheme}
              pieceSet={pieceSet}
              soundEnabled={soundEnabled}
              onStatsChange={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeView === 'learn' && (
          <Suspense fallback={<GameLoadingScreen scene="learn" />}>
            <LearnWorkspace
              boardTheme={boardTheme}
              pieceSet={pieceSet}
              soundEnabled={soundEnabled}
              onOpenOpeningCoach={(lineId) => {
                const target =
                  OPENING_COACH_LINES.find((l) => l.id === lineId) ?? OPENING_COACH_LINES[0];
                if (target) {
                  handleSelectCoachLine(target);
                }
              }}
              onOpenPlayVsCoach={() => {
                setGameMode('stockfish');
                setOpponentKind('coach');
                setActiveView('play');
                setChessPlayPhase('setup');
              }}
              onStatsChange={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeView === 'endgames' && (
          <Suspense fallback={<GameLoadingScreen scene="endgames" />}>
            <EndgamesWorkspace
              boardTheme={boardTheme}
              pieceSet={pieceSet}
              soundEnabled={soundEnabled}
              onStatsChange={refreshArchiveData}
            />
          </Suspense>
        )}

        {activeView === 'archive' && (
          <Suspense fallback={<GameLoadingScreen scene="archive" />}>
            <ArchiveWorkspace
              matches={savedMatches}
              defeatedBots={defeatedBots}
              defeatedLevels={defeatedLevels}
              onLoadSavedMatch={handleLoadSavedMatch}
              onDeleteMatch={(id) => setSavedMatches(deleteSavedMatch(id))}
              onClearMatches={() => setSavedMatches(clearSavedMatches())}
              onImportPositionOrGame={handleImportPositionOrGame}
            />
          </Suspense>
        )}
            </div>
          </div>
        )}
          </>
        )}
      </main>
      )}

      <footer className="border-t border-stone-200/80 dark:border-stone-800/80 py-5 px-4 sm:px-6 text-xs text-stone-500 dark:text-stone-400">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
          <span>SquareEight Arcade · Made by Anas Messaoud, Prinzessin Leon und Felix</span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Sound: {soundEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={handleToggleDarkMode}
              className="hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Theme: {effectiveDarkMode ? 'Dark' : 'Light'}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Preferences
            </button>
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Report Bug / Player
            </button>
            {myAdminPms.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedPmChatId(myAdminPms[0]?.id ?? null);
                  setPmModalOpen(true);
                }}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <MessageSquare className="w-3 h-3" aria-hidden="true" />
                <span>
                  Moderator PM{totalUnreadPlayerPms > 0 ? ` (${totalUnreadPlayerPms})` : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAdminModalOpen(true)}
              className={`hover:text-stone-900 dark:hover:text-stone-200 transition-colors ${
                adminStatus.isAdmin ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''
              }`}
            >
              {adminStatus.isAdmin ? 'Admin Console' : 'Admin'}
            </button>
          </div>
        </div>
      </footer>

      {/* Global Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-settings-title"
            className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-6 shadow-xl space-y-5 animate-chess-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-stone-200/80 dark:border-stone-800 pb-3.5">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h2
                  id="global-settings-title"
                  className="font-display text-base font-bold text-stone-900 dark:text-stone-100"
                >
                  Preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close Settings"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Player Nickname */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = settingsNicknameDraft.trim();
                  if (!cleaned) {
                    setSettingsNicknameError('Please enter a nickname.');
                    return;
                  }
                  setSettingsNicknameError(null);
                  setSettingsNicknameSaving(true);
                  setSettingsNicknameSaved(false);
                  void handleSaveNickname(cleaned)
                    .then((saved) => {
                      setSettingsNicknameDraft(saved);
                      setSettingsNicknameSaved(true);
                    })
                    .finally(() => {
                      setSettingsNicknameSaving(false);
                    });
                }}
                className="space-y-2 pb-3.5 border-b border-stone-200/70 dark:border-stone-800/70"
              >
                <div>
                  <label
                    htmlFor="preferences-nickname-input"
                    className="font-semibold text-stone-900 dark:text-stone-100 block"
                  >
                    Player Nickname
                  </label>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                    Saved permanently on this device and shown across online games &amp; leaderboards.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="preferences-nickname-input"
                    type="text"
                    value={settingsNicknameDraft}
                    onChange={(e) => {
                      setSettingsNicknameDraft(e.target.value);
                      if (settingsNicknameSaved) setSettingsNicknameSaved(false);
                      if (settingsNicknameError) setSettingsNicknameError(null);
                    }}
                    maxLength={32}
                    placeholder="Enter nickname…"
                    className="flex-1 min-w-0 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                  />
                  <button
                    type="submit"
                    disabled={settingsNicknameSaving}
                    className="rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {settingsNicknameSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
                {settingsNicknameError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {settingsNicknameError}
                  </p>
                )}
                {settingsNicknameSaved && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Nickname saved!
                  </p>
                )}
              </form>

              {/* Cork7 Ski Physics Mode */}
              <div className="space-y-2.5">
                <div>
                  <div className="font-semibold text-stone-900 dark:text-stone-100">
                    Cork7 Ski Physics
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                    {skiLegacyPhysics
                      ? 'Legacy mode: original arcadey rail carving and fixed slope gravity.'
                      : 'Pro Alpine: momentum drift carving, real slope pitch, crest airtime & landing pump.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                  <button
                    type="button"
                    onClick={() => setSkiLegacyPhysics(false)}
                    className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                      !skiLegacyPhysics
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    Pro Alpine
                  </button>
                  <button
                    type="button"
                    onClick={() => setSkiLegacyPhysics(true)}
                    className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                      skiLegacyPhysics
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    Legacy Physics
                  </button>
                </div>
              </div>

              {/* Sound & Appearance */}
              <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between py-3">
                  <span className="font-medium text-stone-800 dark:text-stone-200">
                    Game Sound Effects
                  </span>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                      soundEnabled
                        ? 'bg-emerald-700 text-white'
                        : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {soundEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between py-3 gap-2">
                  <div className="min-w-0">
                    <span className="font-medium text-stone-800 dark:text-stone-200 block">
                      Appearance Theme
                    </span>
                    {themeMode === 'system' && (
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        Follows device setting ({systemPrefersDark ? 'Dark' : 'Light'})
                      </span>
                    )}
                  </div>
                  <div className="inline-flex rounded-lg bg-stone-100 dark:bg-stone-900 p-0.5 shrink-0" role="group" aria-label="Appearance Theme">
                    <button
                      type="button"
                      onClick={() => handleSetThemeMode('system')}
                      aria-pressed={themeMode === 'system'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        themeMode === 'system'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      <Monitor className="w-3 h-3" aria-hidden="true" />
                      <span>Auto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetThemeMode('light')}
                      aria-pressed={themeMode === 'light'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        themeMode === 'light'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      <Sun className="w-3 h-3" aria-hidden="true" />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetThemeMode('dark')}
                      aria-pressed={themeMode === 'dark'}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        themeMode === 'dark'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                      }`}
                    >
                      <Moon className="w-3 h-3" aria-hidden="true" />
                      <span>Dark</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-stone-800 dark:text-stone-200">
                      Accent Color
                    </span>
                    <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      {ACCENT_COLOR_PRESETS.find((p) => p.id === accentColor)?.label ?? 'Emerald'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Accent color">
                    {ACCENT_COLOR_PRESETS.map((preset) => {
                      const active = accentColor === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setAccentColor(preset.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-emerald-700 dark:border-emerald-400 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                              : 'border-stone-200 dark:border-stone-700/80 bg-stone-50 dark:bg-stone-900/70 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          <span
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-1 ring-black/10 dark:ring-white/15"
                            style={{ backgroundColor: preset.swatchHex }}
                            aria-hidden="true"
                          >
                            {active && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                          </span>
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Chess Animation Speed */}
              <div className="space-y-2 border-t border-stone-200/70 dark:border-stone-800/70 pt-3">
                <div>
                  <div className="font-semibold text-stone-900 dark:text-stone-100">
                    Chess Animation Speed
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                    Controls piece slide &amp; knight leap speed on the chessboard.
                  </p>
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                  {(
                    [
                      { id: 'instant', label: 'Instant' },
                      { id: 'snappy', label: 'Snappy' },
                      { id: 'smooth', label: 'Smooth' },
                      { id: 'cinematic', label: 'Cinema' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnimationSpeed(opt.id)}
                      className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                        animationSpeed === opt.id
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-1">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        </div>
      )}

      {adminModalOpen && (
        <Suspense fallback={<ModalLoadingScreen label="Opening Admin Console…" />}>
          <AdminPanelModal
            open={adminModalOpen}
            onClose={() => setAdminModalOpen(false)}
            user={firebaseUser}
            playerNickname={onlineNickname}
            adminStatus={adminStatus}
            globalConfig={globalArcadeConfig}
            updateRemainingSeconds={updateRemainingSeconds}
            onSignInGoogle={async () => {
              const u = await signInWithGoogle();
              setFirebaseUser(u);
            }}
            onSignOut={async () => {
              await signOutFirebase();
              setFirebaseUser(null);
              setActiveOnlineGame(null);
            }}
            onResetLocalXp={(alsoResetUnlocks) => {
              const updated = resetArcadeXp({ alsoResetUnlocks });
              setArcadeState(updated);
              if (alsoResetUnlocks) {
                setBoardTheme((cur) =>
                  cur === 'tournament' || cur === 'walnut' || cur === 'slate' ? cur : 'tournament'
                );
              }
            }}
            onTriggerJumpscare={() => {
              if (!canUserAccessJumpscares(firebaseUser)) return;
              setActivePrank({ effectId: 'skull_666' });
              setAdminModalOpen(false);
            }}
            onTriggerPrank={(payload) => {
              if (!canUserAccessJumpscares(firebaseUser)) return;
              setActivePrank(payload);
            }}
          />
        </Suspense>
      )}

      {activePrank && (
        <JumpscareOverlay
          effectId={activePrank.effectId}
          headline={activePrank.headline}
          message={activePrank.message}
          onDismiss={handleDismissPrank}
        />
      )}

      {reportModalOpen && (
        <Suspense fallback={<ModalLoadingScreen label="Opening Report Form…" />}>
          <PlayerReportModal
            open={reportModalOpen}
            onClose={() => setReportModalOpen(false)}
            user={firebaseUser}
            playerName={onlineNickname}
            currentArea={activeGame === 'leaderboards' || activeGame === 'pixelpfad' || activeGame === 'metrodash' || activeGame === 'crownclash' ? 'hub' : activeGame}
            onEnsureAuth={async () => {
              if (auth.currentUser) return auth.currentUser;
              try {
                const guest = await signInGuestAnonymously();
                setFirebaseUser(guest);
                return guest;
              } catch {
                return null;
              }
            }}
          />
        </Suspense>
      )}

      {pmModalOpen && (
        <Suspense fallback={<ModalLoadingScreen label="Opening Messages…" />}>
          <PlayerPmModal
            open={pmModalOpen}
            onClose={() => setPmModalOpen(false)}
            user={firebaseUser}
            playerName={onlineNickname}
            threads={myAdminPms}
            initialChatId={selectedPmChatId}
          />
        </Suspense>
      )}

      {myAdminPms.length > 0 && !pmModalOpen && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            type="button"
            onClick={() => {
              setSelectedPmChatId(latestUnreadPm?.id ?? myAdminPms[0]?.id ?? null);
              setPmModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-stone-900/95 text-white px-3.5 py-2 text-xs font-bold shadow-xl hover:bg-stone-800 transition-all backdrop-blur-md"
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Moderator PM</span>
            {totalUnreadPlayerPms > 0 && (
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                {totalUnreadPlayerPms}
              </span>
            )}
          </button>
        </div>
      )}

      {adminStatus.isAdmin && (
        <div className="fixed bottom-4 left-4 z-40">
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-stone-900/90 text-white px-3.5 py-2 text-xs font-bold shadow-xl hover:bg-stone-800 transition-all backdrop-blur-md"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Admin Active ({adminStatus.roleName || (adminStatus.role === 'owner' ? 'Owner' : 'Mod')})</span>
          </button>
        </div>
      )}

      {xpToast && (
        <div
          key={xpToast.id}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-16 right-4 z-50 flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-stone-900/95 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md animate-chess-modal"
        >
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          {xpToast.amount > 0 && (
            <span className="font-mono font-black text-emerald-400 tabular-nums">
              +{xpToast.amount} XP
            </span>
          )}
          {xpToast.reason && <span className="text-stone-200">{xpToast.reason}</span>}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
