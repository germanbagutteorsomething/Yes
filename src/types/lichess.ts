export interface LichessPerfStat {
  games?: number;
  rating?: number;
  rd?: number;
  prog?: number;
  prov?: boolean;
}

export interface LichessAccount {
  id: string;
  username: string;
  title?: string;
  url?: string;
  perfs?: {
    bullet?: LichessPerfStat;
    blitz?: LichessPerfStat;
    rapid?: LichessPerfStat;
    classical?: LichessPerfStat;
    correspondence?: LichessPerfStat;
  };
}

export interface LichessUserSummary {
  id: string;
  name: string;
  title?: string;
  rating?: number;
  provisional?: boolean;
  aiLevel?: number;
}

export interface LichessChallenge {
  id: string;
  url?: string;
  status: string;
  challenger: LichessUserSummary;
  destUser?: LichessUserSummary;
  variant: {
    key: string;
    name: string;
    short?: string;
  };
  rated: boolean;
  speed: string;
  timeControl: {
    type: string;
    limit?: number;
    increment?: number;
    daysPerTurn?: number;
    show?: string;
  };
  color: 'white' | 'black' | 'random';
  direction?: 'in' | 'out';
}

export interface LichessNowPlayingGame {
  gameId: string;
  fullId: string;
  color: 'white' | 'black';
  fen: string;
  hasMoved: boolean;
  isMyTurn: boolean;
  lastMove?: string;
  opponent: {
    id?: string | null;
    username: string;
    rating?: number;
    ai?: number;
  };
  rated: boolean;
  speed: string;
  variant: {
    key: string;
    name: string;
  };
  secondsLeft?: number;
}

export type LichessGameStatus =
  | 'created'
  | 'started'
  | 'aborted'
  | 'mate'
  | 'resign'
  | 'stalemate'
  | 'timeout'
  | 'draw'
  | 'outoftime'
  | 'cheat'
  | 'noStart'
  | 'unknownFinish'
  | 'variantEnd';

export interface LichessGameState {
  gameId: string;
  fullId?: string;
  variantKey: string;
  variantName: string;
  rated: boolean;
  speed: string;
  clockInitialMs: number;
  clockIncrementMs: number;
  white: LichessUserSummary;
  black: LichessUserSummary;
  initialFen: string;
  moves: string;
  wtime: number;
  btime: number;
  winc: number;
  binc: number;
  status: LichessGameStatus;
  winner?: 'white' | 'black';
  wdraw?: boolean;
  bdraw?: boolean;
  wtakeback?: boolean;
  btakeback?: boolean;
  opponentGone?: boolean;
  claimWinInSeconds?: number;
  url: string;
}

export interface LichessChatMessage {
  username: string;
  text: string;
  room: 'player' | 'spectator';
}

export interface LichessSeekPreset {
  id: string;
  label: string;
  timeMin: number;
  incrementSec: number;
  speedLabel: string;
}

export interface LichessChallengePreset {
  id: string;
  label: string;
  timeSec: number;
  incrementSec: number;
  speedLabel: string;
}

/** Public pool seeks on Lichess Board API allow Rapid (>= 8 min est.) and Classical. */
export const LICHESS_PUBLIC_SEEK_PRESETS: LichessSeekPreset[] = [
  { id: '10+0', label: '10+0', timeMin: 10, incrementSec: 0, speedLabel: 'Rapid' },
  { id: '10+5', label: '10+5', timeMin: 10, incrementSec: 5, speedLabel: 'Rapid' },
  { id: '15+10', label: '15+10', timeMin: 15, incrementSec: 10, speedLabel: 'Rapid' },
  { id: '30+0', label: '30+0', timeMin: 30, incrementSec: 0, speedLabel: 'Classical' },
  { id: '30+20', label: '30+20', timeMin: 30, incrementSec: 20, speedLabel: 'Classical' },
];

/** Direct user/bot/AI challenges allow Blitz as well as Rapid & Classical. */
export const LICHESS_CHALLENGE_PRESETS: LichessChallengePreset[] = [
  { id: '3+2', label: '3+2', timeSec: 180, incrementSec: 2, speedLabel: 'Blitz' },
  { id: '5+0', label: '5+0', timeSec: 300, incrementSec: 0, speedLabel: 'Blitz' },
  { id: '5+3', label: '5+3', timeSec: 300, incrementSec: 3, speedLabel: 'Blitz' },
  { id: '10+0', label: '10+0', timeSec: 600, incrementSec: 0, speedLabel: 'Rapid' },
  { id: '10+5', label: '10+5', timeSec: 600, incrementSec: 5, speedLabel: 'Rapid' },
  { id: '15+10', label: '15+10', timeSec: 900, incrementSec: 10, speedLabel: 'Rapid' },
];

export const LICHESS_POPULAR_BOTS: {
  username: string;
  label: string;
  eloLabel: string;
  note: string;
}[] = [
  { username: 'maia1', label: 'Maia 1100', eloLabel: '~1100', note: 'Human-like neural bot' },
  { username: 'maia5', label: 'Maia 1500', eloLabel: '~1500', note: 'Club-level human style' },
  { username: 'maia9', label: 'Maia 1900', eloLabel: '~1900', note: 'Strong tactical sparring' },
];
