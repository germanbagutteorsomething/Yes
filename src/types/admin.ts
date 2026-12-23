import type { DailyChallengeMetric } from './arcade';

export type AdminBannerTone = 'info' | 'event' | 'warning';

export type AdminControlledGameId = 'chess' | 'drift' | 'ski' | 'pool' | 'heist' | 'brawl' | 'striker' | 'referee' | 'sketch' | 'hookshot' | 'autobahn' | 'batcave' | 'blockblast' | 'brickblitz' | 'dinorunner' | 'casino' | 'pixelpfad' | 'metrodash' | 'crownclash';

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
  tournamentActive: boolean;
  tournamentTitle: string;
  tournamentGame: AdminControlledGameId;
  tournamentStatus: 'upcoming' | 'registering' | 'active' | 'completed';
  tournamentPrizeXp: number;
  pollActive: boolean;
  pollQuestion: string;
  pollOptionA: string;
  pollOptionB: string;
  pollOptionC: string;
  pollVotesA: number;
  pollVotesB: number;
  pollVotesC: number;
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

export type AdminPermissionKey =
  | 'manageSiteControls'
  | 'manageXpResets'
  | 'viewOnlineUsers'
  | 'moderateUsers'
  | 'sendAlerts'
  | 'manageLiveRooms'
  | 'manageInbox'
  | 'managePms'
  | 'spectateSolo'
  | 'viewAuditLog';

export type AdminPermissionsMap = Record<AdminPermissionKey, boolean>;

export type AdminRoleColor = 'emerald' | 'sky' | 'amber' | 'violet' | 'rose' | 'stone';

export interface AdminRoleRecord {
  id: string;
  name: string;
  description: string;
  color: AdminRoleColor;
  permissions: AdminPermissionsMap;
  createdByUid: string;
  updatedAtMs: number;
}

export interface AdminPermissionDefinition {
  key: AdminPermissionKey;
  label: string;
  description: string;
  category: 'Site & Economy' | 'Players & Moderation' | 'Games & Rooms' | 'Support & Logs';
}

export const ADMIN_PERMISSION_DEFINITIONS: AdminPermissionDefinition[] = [
  {
    key: 'manageSiteControls',
    label: 'Site Controls & Live-Ops',
    description: 'Edit banners, XP boost, featured games, word filters, update countdown, and maintenance mode.',
    category: 'Site & Economy',
  },
  {
    key: 'manageXpResets',
    label: 'XP & Unlock Resets',
    description: 'Reset individual player XP or trigger global XP & Locker unlock resets.',
    category: 'Site & Economy',
  },
  {
    key: 'viewOnlineUsers',
    label: 'View Online Players',
    description: 'See live online users, active games, hosts, and device types.',
    category: 'Players & Moderation',
  },
  {
    key: 'moderateUsers',
    label: 'Ban & User Moderation',
    description: 'Ban/unban players, reset player nicknames, and prune presence heartbeats.',
    category: 'Players & Moderation',
  },
  {
    key: 'sendAlerts',
    label: 'Send Player Alerts',
    description: 'Send and delete direct UID alerts or game-wide broadcast pop-ups.',
    category: 'Players & Moderation',
  },
  {
    key: 'manageLiveRooms',
    label: 'Manage Live Rooms',
    description: 'View, inspect, abort, or delete active Chess, Pool, Drift, and SketchRush rooms.',
    category: 'Games & Rooms',
  },
  {
    key: 'spectateSolo',
    label: 'Spectate Solo & Bot Games',
    description: 'Watch live singleplayer & bot sessions and delete solo match records.',
    category: 'Games & Rooms',
  },
  {
    key: 'manageInbox',
    label: 'Triage Report Inbox',
    description: 'Read, resolve, dismiss, and delete player bug and abuse reports.',
    category: 'Support & Logs',
  },
  {
    key: 'managePms',
    label: 'Private Admin PMs',
    description: 'Start, read, reply to, close, and delete 1-on-1 support threads with players.',
    category: 'Support & Logs',
  },
  {
    key: 'viewAuditLog',
    label: 'View Audit Log',
    description: 'Inspect the immutable chronological log of admin actions.',
    category: 'Support & Logs',
  },
];

export const OWNER_FULL_PERMISSIONS: AdminPermissionsMap = {
  manageSiteControls: true,
  manageXpResets: true,
  viewOnlineUsers: true,
  moderateUsers: true,
  sendAlerts: true,
  manageLiveRooms: true,
  manageInbox: true,
  managePms: true,
  spectateSolo: true,
  viewAuditLog: true,
};

export const DEFAULT_MODERATOR_PERMISSIONS: AdminPermissionsMap = {
  manageSiteControls: false,
  manageXpResets: false,
  viewOnlineUsers: true,
  moderateUsers: true,
  sendAlerts: true,
  manageLiveRooms: true,
  manageInbox: true,
  managePms: true,
  spectateSolo: true,
  viewAuditLog: false,
};

export const ADMIN_ROLE_PRESETS: {
  id: string;
  name: string;
  description: string;
  color: AdminRoleColor;
  permissions: AdminPermissionsMap;
}[] = [
  {
    id: 'preset-support',
    name: 'Support Agent',
    description: 'Handles player bug reports, 1-on-1 support PMs, and player alerts only.',
    color: 'sky',
    permissions: {
      manageSiteControls: false,
      manageXpResets: false,
      viewOnlineUsers: true,
      moderateUsers: false,
      sendAlerts: true,
      manageLiveRooms: false,
      manageInbox: true,
      managePms: true,
      spectateSolo: false,
      viewAuditLog: false,
    },
  },
  {
    id: 'preset-room-mod',
    name: 'Room Moderator',
    description: 'Monitors live multiplayer rooms, spectates games, and bans rule-breakers.',
    color: 'emerald',
    permissions: {
      manageSiteControls: false,
      manageXpResets: false,
      viewOnlineUsers: true,
      moderateUsers: true,
      sendAlerts: true,
      manageLiveRooms: true,
      manageInbox: true,
      managePms: true,
      spectateSolo: true,
      viewAuditLog: false,
    },
  },
  {
    id: 'preset-live-ops',
    name: 'Live-Ops Manager',
    description: 'Manages banners, XP boosts, featured games, and rooms without global XP resets.',
    color: 'violet',
    permissions: {
      manageSiteControls: true,
      manageXpResets: false,
      viewOnlineUsers: true,
      moderateUsers: false,
      sendAlerts: true,
      manageLiveRooms: true,
      manageInbox: false,
      managePms: false,
      spectateSolo: true,
      viewAuditLog: true,
    },
  },
  {
    id: 'preset-scout',
    name: 'Read-Only Scout',
    description: 'Can view online players, spectate solo sessions, and inspect the audit log without editing.',
    color: 'amber',
    permissions: {
      manageSiteControls: false,
      manageXpResets: false,
      viewOnlineUsers: true,
      moderateUsers: false,
      sendAlerts: false,
      manageLiveRooms: false,
      manageInbox: false,
      managePms: false,
      spectateSolo: true,
      viewAuditLog: true,
    },
  },
];

export interface AdminMemberRecord {
  uid: string;
  email: string;
  role: 'owner' | 'moderator';
  roleId: string;
  roleName: string;
  permissions: AdminPermissionsMap;
  addedByUid: string;
  updatedAtMs: number;
}

export interface StaffBadgeRecord {
  uid: string;
  role: 'owner' | 'moderator';
  roleName: string;
  color: AdminRoleColor;
  visibility: 'public';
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
  { id: 'hookshot', label: 'Hookshot Courier', subtitle: '2D Rooftop Swing Platformer & Time Trials' },
  { id: 'autobahn', label: 'Autobahn Sim', subtitle: 'First-Person German Driving Simulator' },
  { id: 'batcave', label: 'Bat Cave', subtitle: 'Fast-Paced Cavern Flight & Crystal Chase' },
  { id: 'blockblast', label: 'Block Blast', subtitle: '8×8 Gem Block Puzzle & Combo Clears' },
  { id: 'brickblitz', label: 'Brick Blitz', subtitle: '12-Level Brick Breaker & Power-Ups' },
  { id: 'dinorunner', label: 'Dino Runner', subtitle: 'Pixel Endless Runner · T-Rex, Flieger & Rakete' },
  { id: 'casino', label: 'Grand Salon Casino', subtitle: 'Spielautomat, Blackjack & Europäisches Roulette' },
  { id: 'pixelpfad', label: "Pixelpfad (Jump'n'Run)", subtitle: 'Pixel Precision Platformer & Coin Run' },
  { id: 'metrodash', label: 'Metro Dash 3D', subtitle: 'Subway Surfers-style 3D Endless Runner' },
  { id: 'crownclash', label: 'Crown Clash 3D', subtitle: 'Real-time 3D Card Strategy Tower Defense' },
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
  tournamentActive: false,
  tournamentTitle: 'Daily Blitz Championship',
  tournamentGame: 'chess',
  tournamentStatus: 'upcoming',
  tournamentPrizeXp: 500,
  pollActive: false,
  pollQuestion: 'Which game mode should we feature next weekend?',
  pollOptionA: 'Blitz Chess 3+0',
  pollOptionB: 'Apex GT Drift Time Attack',
  pollOptionC: 'Pool 9-Ball Online',
  pollVotesA: 0,
  pollVotesB: 0,
  pollVotesC: 0,
  updatedByUid: '',
  updatedAtMs: 0,
};
