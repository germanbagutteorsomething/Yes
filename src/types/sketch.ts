export type SketchWordPack = 'mixed' | 'classic' | 'animals' | 'food' | 'sports' | 'objects';

export type SketchTool = 'pen' | 'eraser' | 'fill' | 'line' | 'rect' | 'circle';

export type SketchRoomStatus = 'open' | 'active' | 'finished' | 'aborted';

export type SketchRoomPhase = 'lobby' | 'choosing' | 'drawing' | 'round-end' | 'game-over';

export type SketchVisibility = 'public' | 'link';

export interface SketchRoom {
  id: string;
  status: SketchRoomStatus;
  visibility: SketchVisibility;
  hostUid: string;
  hostName: string;
  wordPack: SketchWordPack;
  maxPlayers: number;
  totalRounds: number;
  drawTimeSec: number;
  playerCount: number;
  playerUids: string[];
  turnOrder: string[];
  turnIndex: number;
  turnSeq: number;
  currentRound: number;
  phase: SketchRoomPhase;
  drawerUid: string;
  drawerName: string;
  wordHash: string;
  wordLength: number;
  wordHint: string;
  wordReveal: string;
  guessedUids: string[];
  clearSeq: number;
  turnEndsAtMs: number;
  winnerUid: string;
  winnerName: string;
  lastStatusText: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SketchPlayer {
  uid: string;
  roomId: string;
  nickname: string;
  avatarColor: string;
  score: number;
  roundDelta: number;
  streak: number;
  guessedTurnSeq: number;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface SketchStroke {
  id: string;
  roomId: string;
  authorUid: string;
  turnSeq: number;
  seq: number;
  tool: SketchTool;
  color: string;
  size: number;
  data: string;
  createdAtMs: number;
}

export interface SketchMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderName: string;
  kind: 'chat' | 'correct' | 'system';
  text: string;
  turnSeq: number;
  createdAtMs: number;
}

export interface SketchDrawerSecret {
  id: 'current';
  roomId: string;
  drawerUid: string;
  turnSeq: number;
  wordChoices: string[];
  chosenWord: string;
  updatedAtMs: number;
}

export interface SketchProgressStats {
  gamesPlayed: number;
  wins: number;
  wordsGuessed: number;
  wordsDrawn: number;
  bestScore: number;
  soloSketchesSaved: number;
}
