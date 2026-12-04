export type AdminBannerTone = 'info' | 'event' | 'warning';

export type AdminControlledGameId = 'chess' | 'drift' | 'ski' | 'pool' | 'heist';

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
  updatedByUid: string;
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

export type AdminRoomGameType = 'chess' | 'pool' | 'drift';

export interface AdminRoomSummary {
  gameType: AdminRoomGameType;
  id: string;
  status: 'open' | 'active' | 'finished' | 'aborted';
  visibility: 'public' | 'link';
  hostName: string;
  guestName: string;
  detail: string;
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
  updatedByUid: '',
  updatedAtMs: 0,
};
