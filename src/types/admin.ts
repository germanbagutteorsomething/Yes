import type { DailyChallengeMetric } from './arcade';

export type AdminBannerTone = 'info' | 'event' | 'warning';

export type AdminControlledGameId = 'chess' | 'drift' | 'ski' | 'pool' | 'heist' | 'brawl' | 'striker' | 'referee' | 'sketch';

export type AdminActiveArea = 'hub' | AdminControlledGameId;

export type AdminFeaturedGame = 'default' | AdminControlledGameId;

export type AdminForceTheme = 'user' | 'dark' | 'light';

export interface ArcadeGlobalConfig {
  id: 'global';
  bannerEnabled: boolean;
  bannerTone: AdminBannerTone;
  bannerTitle: string;
  bannerMessage: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  publicLobbiesEnabled: boolean;
  xpMultiplier: number;
  disabledGames: AdminControlledGameId[];
  updateModeActive: boolean;
  updateCountdownSeconds: number;
  updateMessage: string;
  guestPlayEnabled: boolean;
  featuredGame: AdminFeaturedGame;
  forceTheme: AdminForceTheme;
  multiplayerFrozen: boolean;
  blockedWords: string[];
  featuredChessVariant: string;
  featuredDriftTrackId: string;
  featuredSkiMapId: string;
  bonusQuestEnabled: boolean;
  bonusQuestTitle: string;
  bonusQuestDescription: string;
  bonusQuestGame: AdminControlledGameId;
  bonusQuestMetric: DailyChallengeMetric;
  bonusQuestTarget: number;
  bonusQuestRewardXp: number;
  promoActive: boolean;
  promoCode: string;
  promoRewardXp: number;
  xpResetEpoch: number;
  xpResetUnlocks: boolean;
  updatedByUid: string;
  updatedAtMs: number;
}

export interface XpResetCommandRecord {
  uid: string;
  resetNonceMs: number;
  resetUnlocks: boolean;
  resetByUid: string;
  updatedAtMs: number;
}

export interface OnlinePresenceRecord {
  uid: string;
  nickname: string;
  accountType: 'guest' | 'google';
  activeGame: AdminActiveArea;
  host: string;
  userAgentKind: 'desktop' | 'mobile';
  lastSeenAtMs: number;
}

export interface AdminMemberRecord {
  uid: string;
  email: string;
  role: 'owner' | 'moderator';
  addedByUid: string;
  updatedAtMs: number;
}

export type AdminRoomGameType = 'chess' | 'pool' | 'drift' | 'sketch';

export interface AdminRoomSummary {
  gameType: AdminRoomGameType;
  id: string;
  status: 'open' | 'active' | 'finished' | 'aborted';
  visibility: 'public' | 'link';
  hostName: string;
  guestName: string;
  detail: string;
  playerUids?: string[];
  updatedAtMs: number;
}

export interface BannedUserRecord {
  uid: string;
  reason: string;
  bannedByUid: string;
  expiresAtMs: number; // 0 = permanent
  updatedAtMs: number;
}

export interface PlayerAlertRecord {
  id: string;
  targetUid: string; // '' = broadcast to targetGame
  targetGame: 'all' | AdminActiveArea;
  title: string;
  message: string;
  tone: 'info' | 'warning';
  createdByUid: string;
  createdAtMs: number;
}

export type FeedbackReportCategory = 'bug' | 'player' | 'suggestion';
export type FeedbackReportStatus = 'open' | 'resolved' | 'dismissed';

export interface FeedbackReportRecord {
  id: string;
  reporterUid: string;
  reporterName: string;
  reportedUid: string;
  category: FeedbackReportCategory;
  gameArea: AdminActiveArea;
  subject: string;
  message: string;
  host: string;
  status: FeedbackReportStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  detail: string;
  createdAtMs: number;
}

export type AdminChatStatus = 'open' | 'closed';
export type AdminChatSenderRole = 'admin' | 'player';

export interface AdminChatThreadRecord {
  id: string;
  playerUid: string;
  playerName: string;
  adminUid: string;
  adminName: string;
  status: AdminChatStatus;
  lastMessageText: string;
  lastSenderRole: AdminChatSenderRole;
  unreadForPlayer: number;
  unreadForAdmin: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminChatMessageRecord {
  id: string;
  chatId: string;
  senderUid: string;
  senderName: string;
  senderRole: AdminChatSenderRole;
  text: string;
  createdAtMs: number;
}

export interface AdminRoomPreviewData {
  gameType: AdminRoomGameType;
  id: string;
  status: string;
  visibility: string;
  hostUid: string;
  hostName: string;
  guestUid: string;
  guestName: string;
  updatedAtMs: number;
  chess?: {
    variant: string;
    fen: string;
    turn: 'w' | 'b';
    ply: number;
    timeControlId: string;
    whiteClockMs: number;
    blackClockMs: number;
    lastMoveSan: string;
    endHeadline: string;
  };
  pool?: {
    mode: string;
    turn: number;
    shotCount: number;
    ballInHand: boolean;
    activeBallCount: number;
    lastStatusText: string;
    winner: string;
  };
  drift?: {
    trackId: string;
    laps: number;
    hostCarClass: string;
    guestCarClass: string;
    winnerName: string;
    endReason: string;
  };
  sketch?: {
    wordPack: string;
    phase: string;
    currentRound: number;
    totalRounds: number;
    drawTimeSec: number;
    playerCount: number;
    maxPlayers: number;
    drawerUid: string;
    drawerName: string;
    turnSeq: number;
    clearSeq: number;
    wordLength: number;
    wordHint: string;
    wordReveal: string;
    guessedUids: string[];
    turnEndsAtMs: number;
    winnerName: string;
    lastStatusText: string;
  };
}

export type LiveArcadeSessionStatus = 'live' | 'ended';

export interface LiveArcadeSessionRecord {
  id: string;
  uid: string;
  nickname: string;
  gameId: AdminControlledGameId;
  modeLabel: string;
  opponentLabel: string;
  status: LiveArcadeSessionStatus;
  headline: string;
  stateJson: string;
  startedAtMs: number;
  updatedAtMs: number;
}

export const ADMIN_CONTROLLED_GAMES: {
  id: AdminControlledGameId;
  label: string;
  subtitle: string;
}[] = [
  { id: 'chess', label: 'SquareEight Chess', subtitle: 'Play, Puzzles, Endgames, Archive' },
  { id: 'drift', label: 'Apex GT Racing 3D', subtitle: 'Circuits, Time Trial, P2P 1v1' },
  { id: 'ski', label: 'Cork7 Alpine Ski', subtitle: 'Freestyle Park & Backcountry' },
  { id: 'pool', label: 'Pool 2.0 Billiards', subtitle: '8-Ball, 9-Ball, Online Tables' },
  { id: 'heist', label: 'Metro Heist 3D', subtitle: 'Vault Jobs & Police Chases' },
  { id: 'brawl', label: 'Skybound Brawl', subtitle: '2D Platform Fighter vs Bots' },
  { id: 'striker', label: 'Striker Shootout 3D', subtitle: '3D Flick-to-Curve Penalties & Free Kicks' },
  { id: 'referee', label: 'Pitch Official: Referee Sim', subtitle: 'Live Officiating, VAR Replay & Cards' },
  { id: 'sketch', label: 'SketchRush Online', subtitle: 'Multiplayer Drawing & Guessing Rooms' },
];

export const DEFAULT_UPDATE_MESSAGE =
  'A new SquareEight update is deploying. This site will automatically refresh when the countdown ends.';

export const DEFAULT_ARCADE_CONFIG: ArcadeGlobalConfig = {
  id: 'global',
  bannerEnabled: false,
  bannerTone: 'event',
  bannerTitle: '',
  bannerMessage: '',
  maintenanceMode: false,
  maintenanceMessage:
    'SquareEight Arcade is currently undergoing quick maintenance. Please check back in a few minutes.',
  publicLobbiesEnabled: true,
  xpMultiplier: 1,
  disabledGames: [],
  updateModeActive: false,
  updateCountdownSeconds: 60,
  updateMessage: DEFAULT_UPDATE_MESSAGE,
  guestPlayEnabled: true,
  featuredGame: 'default',
  forceTheme: 'user',
  multiplayerFrozen: false,
  blockedWords: [],
  featuredChessVariant: 'none',
  featuredDriftTrackId: '',
  featuredSkiMapId: '',
  bonusQuestEnabled: false,
  bonusQuestTitle: 'Weekend Featured Challenge',
  bonusQuestDescription: 'Complete the featured community objective to earn bonus Arcade XP.',
  bonusQuestGame: 'chess',
  bonusQuestMetric: 'chessWins',
  bonusQuestTarget: 2,
  bonusQuestRewardXp: 150,
  promoActive: false,
  promoCode: '',
  promoRewardXp: 100,
  xpResetEpoch: 0,
  xpResetUnlocks: false,
  updatedByUid: '',
  updatedAtMs: 0,
};
