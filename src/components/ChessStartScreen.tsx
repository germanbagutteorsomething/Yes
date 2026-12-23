import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Flame,
  Globe,
  GraduationCap,
  Lock,
  Palette,
  Play,
  ShieldCheck,
  Sliders,
  Swords,
  Users,
} from 'lucide-react';
import type { StoredLichessAuth } from '../engine/lichessService';
import type { OnlineChessGame, OnlineVisibility } from '../engine/onlineChessService';
import type {
  LichessChallenge,
  LichessGameState,
  LichessNowPlayingGame,
} from '../types/lichess';
import type { BannedUserRecord } from '../types/admin';
import { ARCADE_UNLOCKABLES, type StoredArcadeState } from '../types/arcade';
import {
  BOT_PROFILES,
  COACH_PROFILES,
  GAME_VARIANTS,
  STOCKFISH_LEVELS,
  TIME_CONTROLS,
  type BoardTheme,
  type BotId,
  type BotTier,
  type CoachId,
  type CrazyhouseSetupMode,
  type GameMode,
  type GameVariant,
  type OpponentKind,
  type PieceSet,
  type SideChoice,
  type StockfishLevelNumber,
  type StoredChessElo,
  type TimeControlId,
  type VariantCategory,
} from '../types/chess';
import { isItemUnlocked } from '../utils/arcadeProgress';
import { getChessRankTitle } from '../utils/elo';
import { LichessPanel } from './LichessPanel';
import { OnlineChessPanel } from './OnlineChessPanel';

export type SetupOpponentChoice =
  | 'coach'
  | 'stockfish'
  | 'bot'
  | 'two-player'
  | 'online'
  | 'lichess';

const BOARD_SWATCHES: { id: BoardTheme; label: string; light: string; dark: string }[] = [
  { id: 'tournament', label: 'Green', light: '#EEEED2', dark: '#769656' },
  { id: 'walnut', label: 'Walnut', light: '#F0D9B5', dark: '#B58863' },
  { id: 'slate', label: 'Slate', light: '#E6E9EE', dark: '#6B7D92' },
  { id: 'midnight', label: 'Midnight', light: '#CBD5E1', dark: '#1E293B' },
  { id: 'coral', label: 'Coral Clay', light: '#F4ECE4', dark: '#B95742' },
  { id: 'amethyst', label: 'Amethyst', light: '#EFEBF8', dark: '#6D4C9E' },
  { id: 'royal', label: 'Royal', light: '#F5EED6', dark: '#1B5E3F' },
  { id: 'obsidian', label: 'Carbon Gold', light: '#D6D3CD', dark: '#27272A' },
  { id: 'nordic', label: 'Nordic Frost', light: '#EBF4FA', dark: '#3B6E8C' },
  { id: 'sage', label: 'Matcha Sage', light: '#F2F6EE', dark: '#5B7F5E' },
  { id: 'mahogany', label: 'Mahogany', light: '#F4E6D3', dark: '#7C2D12' },
  { id: 'goldleaf', label: 'Goldleaf', light: '#FAF5E4', dark: '#9A7422' },
];

interface ChessStartScreenProps {
  // Active game resume status
  hasInProgressGame: boolean;
  inProgressMovesCount: number;
  inProgressSummary: string;
  onResumeInProgress: () => void;

  // Player stats
  chessElo: StoredChessElo;
  defeatedLevels: StockfishLevelNumber[];
  defeatedBots: BotId[];

  // Current setup configuration
  gameMode: GameMode;
  opponentKind: OpponentKind;
  stockfishLevel: StockfishLevelNumber;
  selectedBotId: BotId;
  selectedCoachId: CoachId;
  coachWarnOnBlunder: boolean;
  variant: GameVariant;
  crazyhouseSetup: CrazyhouseSetupMode;
  sideChoice: SideChoice;
  timeControlId: TimeControlId;
  autoFlipTwoPlayer: boolean;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  arcadeState: StoredArcadeState;
  boardUnlockNotice: string | null;

  // Config mutators / start action
  onSelectOpponentMode: (choice: SetupOpponentChoice) => void;
  onSelectStockfishLevel: (lvl: StockfishLevelNumber) => void;
  onSelectBotId: (botId: BotId) => void;
  onSelectCoachId: (coachId: CoachId) => void;
  onToggleCoachWarnOnBlunder: () => void;
  onSelectVariant: (variant: GameVariant) => void;
  onSelectCrazyhouseSetup: (setup: CrazyhouseSetupMode) => void;
  onSelectSide: (side: SideChoice) => void;
  onSelectTimeControl: (tc: TimeControlId) => void;
  onToggleAutoFlipTwoPlayer: () => void;
  onSelectBoardTheme: (theme: BoardTheme) => void;
  onSelectPieceSet: (pieceSet: PieceSet) => void;
  onStartMatch: () => void;

  // Online integration
  authReady: boolean;
  firebaseUser: User | null;
  onlineNickname: string;
  onSaveNickname: (name: string) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignInGuest: () => Promise<void>;
  onSignOut: () => Promise<void>;
  activeOnlineGame: OnlineChessGame | null;
  pendingInviteGame: OnlineChessGame | null;
  openLobbyGames: OnlineChessGame[];
  myOnlineGames: OnlineChessGame[];
  rematchRoom: OnlineChessGame | null;
  onlineBusy: boolean;
  onlineError: string | null;
  onClearOnlineError: () => void;
  onCreateOnlineChallenge: (visibility: OnlineVisibility) => Promise<void>;
  onJoinOnlineByCode: (code: string) => Promise<void>;
  onAcceptOnlineChallenge: (gameId: string) => Promise<void>;
  onCancelOnlineChallenge: (gameId: string) => Promise<void>;
  onOpenExistingOnlineGame: (game: OnlineChessGame) => void;
  onLeaveActiveOnlineRoom: () => void;
  onRequestOnlineRematch: () => Promise<void>;
  onAcceptOnlineDraw: () => void;
  onDeclineOnlineDraw: () => void;
  publicLobbiesEnabled?: boolean;
  guestPlayEnabled?: boolean;
  multiplayerFrozen?: boolean;
  activeBan?: BannedUserRecord | null;
  featuredChessVariant?: string;

  // Lichess Live integration
  lichessAuth: StoredLichessAuth | null;
  lichessAuthBusy: boolean;
  lichessError: string | null;
  canLichessPkce: boolean;
  onClearLichessError: () => void;
  onStartLichessPkce: () => Promise<void>;
  onConnectLichessToken: (token: string) => Promise<void>;
  onDisconnectLichess: () => Promise<void>;
  onRefreshLichessLobby: () => Promise<void>;
  activeLichessGame: LichessGameState | null;
  lichessOngoingGames: LichessNowPlayingGame[];
  lichessChallenges: LichessChallenge[];
  isLichessSeeking: boolean;
  lichessSeekWaitSec: number;
  lichessBusy: boolean;
  lichessMyColor: 'w' | 'b' | null;
  onStartLichessSeek: (params: {
    rated: boolean;
    timeMin: number;
    incrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => void;
  onCancelLichessSeek: () => void;
  onChallengeLichessUser: (params: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<void>;
  onChallengeLichessAi: (params: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<void>;
  onAcceptLichessChallenge: (challengeId: string) => Promise<void>;
  onDeclineLichessChallenge: (challengeId: string) => Promise<void>;
  onCancelLichessChallenge: (challengeId: string) => Promise<void>;
  onOpenLichessGame: (gameId: string) => void;
  onLeaveActiveLichessGame: () => void;
  onAcceptLichessDraw: () => Promise<void>;
  onDeclineLichessDraw: () => Promise<void>;
  onClaimLichessVictory: () => Promise<void>;
}

export const ChessStartScreen: React.FC<ChessStartScreenProps> = ({
  hasInProgressGame,
  inProgressMovesCount,
  inProgressSummary,
  onResumeInProgress,
  chessElo,
  defeatedLevels,
  defeatedBots,
  gameMode,
  opponentKind,
  stockfishLevel,
  selectedBotId,
  selectedCoachId,
  coachWarnOnBlunder,
  variant,
  crazyhouseSetup,
  sideChoice,
  timeControlId,
  autoFlipTwoPlayer,
  boardTheme,
  pieceSet,
  arcadeState,
  boardUnlockNotice,
  onSelectOpponentMode,
  onSelectStockfishLevel,
  onSelectBotId,
  onSelectCoachId,
  onToggleCoachWarnOnBlunder,
  onSelectVariant,
  onSelectCrazyhouseSetup,
  onSelectSide,
  onSelectTimeControl,
  onToggleAutoFlipTwoPlayer,
  onSelectBoardTheme,
  onSelectPieceSet,
  onStartMatch,
  authReady,
  firebaseUser,
  onlineNickname,
  onSaveNickname,
  onSignInGoogle,
  onSignInGuest,
  onSignOut,
  activeOnlineGame,
  pendingInviteGame,
  openLobbyGames,
  myOnlineGames,
  rematchRoom,
  onlineBusy,
  onlineError,
  onClearOnlineError,
  onCreateOnlineChallenge,
  onJoinOnlineByCode,
  onAcceptOnlineChallenge,
  onCancelOnlineChallenge,
  onOpenExistingOnlineGame,
  onLeaveActiveOnlineRoom,
  onRequestOnlineRematch,
  onAcceptOnlineDraw,
  onDeclineOnlineDraw,
  publicLobbiesEnabled = true,
  guestPlayEnabled = true,
  multiplayerFrozen = false,
  activeBan = null,
  featuredChessVariant = 'none',
  lichessAuth,
  lichessAuthBusy,
  lichessError,
  canLichessPkce,
  onClearLichessError,
  onStartLichessPkce,
  onConnectLichessToken,
  onDisconnectLichess,
  onRefreshLichessLobby,
  activeLichessGame,
  lichessOngoingGames,
  lichessChallenges,
  isLichessSeeking,
  lichessSeekWaitSec,
  lichessBusy,
  lichessMyColor,
  onStartLichessSeek,
  onCancelLichessSeek,
  onChallengeLichessUser,
  onChallengeLichessAi,
  onAcceptLichessChallenge,
  onDeclineLichessChallenge,
  onCancelLichessChallenge,
  onOpenLichessGame,
  onLeaveActiveLichessGame,
  onAcceptLichessDraw,
  onDeclineLichessDraw,
  onClaimLichessVictory,
}) => {
  const activeVariantMeta = GAME_VARIANTS.find((v) => v.id === variant) ?? GAME_VARIANTS[0];
  const [variantTab, setVariantTab] = useState<VariantCategory>(activeVariantMeta.category);
  const [botTierFilter, setBotTierFilter] = useState<'all' | BotTier>('all');
  const [showAppearance, setShowAppearance] = useState<boolean>(false);

  const activeChoice: SetupOpponentChoice =
    gameMode === 'lichess'
      ? 'lichess'
      : gameMode === 'online'
        ? 'online'
        : gameMode === 'two-player'
          ? 'two-player'
          : opponentKind === 'coach'
            ? 'coach'
            : opponentKind === 'bot'
              ? 'bot'
              : 'stockfish';

  const selectedLevel =
    STOCKFISH_LEVELS.find((l) => l.level === stockfishLevel) ?? STOCKFISH_LEVELS[3];
  const selectedBot =
    BOT_PROFILES.find((b) => b.id === selectedBotId) ?? BOT_PROFILES[2];
  const selectedCoach =
    COACH_PROFILES.find((c) => c.id === selectedCoachId) ?? COACH_PROFILES[1];
  const selectedTc =
    TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[4];

  const handleChooseVariantCategory = (cat: VariantCategory) => {
    setVariantTab(cat);
  };

  const handlePickVariant = (vId: GameVariant) => {
    onSelectVariant(vId);
    const found = GAME_VARIANTS.find((v) => v.id === vId);
    if (found) setVariantTab(found.category);
  };

  const opponentSummary =
    activeChoice === 'coach'
      ? `${selectedCoach.name} · ${selectedCoach.eloLabel}`
      : activeChoice === 'stockfish'
        ? `Stockfish · ${selectedLevel.name} (${selectedLevel.eloLabel})`
        : activeChoice === 'bot'
          ? `${selectedBot.name} (${selectedBot.eloLabel})`
          : activeChoice === 'two-player'
            ? 'Pass & Play (Local)'
            : activeChoice === 'lichess'
              ? lichessAuth
                ? `Lichess · @${lichessAuth.account.username}`
                : 'Lichess.org Live'
              : 'Online Match';

  return (
    <div className="mx-auto max-w-[1080px] space-y-6">
      {/* Clean Header & Optional Resume Strip */}
      <section className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {chessElo.rating} Elo
              </span>
              <span aria-hidden="true">·</span>
              <span>{getChessRankTitle(chessElo.rating)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {defeatedLevels.length + defeatedBots.length} opponents beat
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100 [text-wrap:balance]">
              Set up your next chess match
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-xl">
              Pick who you want to face, choose classic rules or Bomb Chess, and jump right onto the board.
            </p>
          </div>

          {hasInProgressGame && (
            <button
              type="button"
              onClick={onResumeInProgress}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-700/35 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Resume Live Match ({inProgressMovesCount} plies · {inProgressSummary})</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Main 2-Column Match Setup Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Step 1 — Who to play against */}
        <section className="lg:col-span-7 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              1. Who are you playing?
            </h2>
            <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
              {opponentSummary}
            </span>
          </div>

          {/* 6-Way Opponent Mode Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {(
              [
                {
                  id: 'coach',
                  label: 'Live Coach',
                  sub: 'Moves & Tips',
                  icon: <GraduationCap className="w-4 h-4" aria-hidden="true" />,
                },
                {
                  id: 'stockfish',
                  label: 'Stockfish AI',
                  sub: '10 Levels',
                  icon: <Cpu className="w-4 h-4" aria-hidden="true" />,
                },
                {
                  id: 'bot',
                  label: 'Personalities',
                  sub: `${BOT_PROFILES.length} Bots`,
                  icon: <Bot className="w-4 h-4" aria-hidden="true" />,
                },
                {
                  id: 'two-player',
                  label: 'Pass & Play',
                  sub: 'Local 2P',
                  icon: <Users className="w-4 h-4" aria-hidden="true" />,
                },
                {
                  id: 'online',
                  label: 'Online 1v1',
                  sub: 'Friends & Lobby',
                  icon: <Globe className="w-4 h-4" aria-hidden="true" />,
                },
                {
                  id: 'lichess',
                  label: 'Lichess Live',
                  sub: 'Real Account',
                  icon: <Swords className="w-4 h-4" aria-hidden="true" />,
                },
              ] as {
                id: SetupOpponentChoice;
                label: string;
                sub: string;
                icon: React.ReactNode;
              }[]
            ).map((opt) => {
              const active = activeChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectOpponentMode(opt.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all duration-150 ${
                    active
                      ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/75 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100 shadow-xs'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/50 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/80'
                  }`}
                >
                  <div
                    className={
                      active
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-stone-500 dark:text-stone-400'
                    }
                  >
                    {opt.icon}
                  </div>
                  <div className="text-xs font-semibold leading-tight whitespace-nowrap">
                    {opt.label}
                  </div>
                  <div className="font-mono text-[11px] opacity-75 whitespace-nowrap">
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Contextual Opponent Details */}
          {activeChoice === 'coach' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  Pick Your Sparring Coach
                </span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  Unrated · Live Commentary
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {COACH_PROFILES.map((c) => {
                  const active = selectedCoachId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectCoachId(c.id)}
                      className={`flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold">{c.name}</span>
                        <span className="font-mono text-[11px] opacity-80 tabular-nums">
                          {c.eloLabel}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {c.title}
                      </span>
                      <span className="text-[11px] opacity-75 mt-1 leading-snug">
                        {c.tagline}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    Blunder Guard (Interactive Pause)
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Coach pauses before replying when you blunder so you can rewind and retry
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={coachWarnOnBlunder}
                  onClick={onToggleCoachWarnOnBlunder}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    coachWarnOnBlunder ? 'bg-emerald-700' : 'bg-stone-300 dark:bg-stone-600'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      coachWarnOnBlunder ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
          {activeChoice === 'stockfish' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  Engine Strength
                </span>
                <span className="font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                  {defeatedLevels.length}/{STOCKFISH_LEVELS.length} cleared
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {STOCKFISH_LEVELS.map((lvl) => {
                  const active = stockfishLevel === lvl.level;
                  const beaten = defeatedLevels.includes(lvl.level);
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      onClick={() => onSelectStockfishLevel(lvl.level)}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold tabular-nums">
                          Lv {lvl.level}
                        </span>
                        {beaten && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-label="Defeated"
                          />
                        )}
                      </div>
                      <span className="text-xs font-medium truncate w-full mt-0.5">
                        {lvl.name}
                      </span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {lvl.eloLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeChoice === 'bot' && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'Casual', label: 'Casual' },
                      { id: 'Club', label: 'Club' },
                      { id: 'Master', label: 'Master' },
                      { id: 'Grandmaster', label: 'GM' },
                    ] as { id: 'all' | BotTier; label: string }[]
                  ).map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setBotTierFilter(tier.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        botTierFilter === tier.id
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  {defeatedBots.length}/{BOT_PROFILES.length} beaten
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
                {BOT_PROFILES.filter(
                  (bot) => botTierFilter === 'all' || bot.tier === botTierFilter
                ).map((bot) => {
                  const active = selectedBotId === bot.id;
                  const beaten = defeatedBots.includes(bot.id);
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      onClick={() => onSelectBotId(bot.id)}
                      className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0 text-xs font-semibold">
                          <span className="truncate">{bot.name}</span>
                          {beaten && (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              aria-label="Defeated"
                            />
                          )}
                        </span>
                        <span className="font-mono text-xs opacity-75 shrink-0 tabular-nums">
                          {bot.eloLabel}
                        </span>
                      </div>
                      <span className="text-[11px] opacity-75 mt-0.5 truncate w-full">
                        {bot.tier} · {bot.tagline}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeChoice === 'two-player' && (
            <div className="space-y-4 pt-1">
              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-4 space-y-2">
                <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Local Over-the-Board Match
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                  Share one screen or play side by side. Both players get full variant rules, legal move highlights, and separate clocks if you pick a time control.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/40 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    Auto-Flip Board After Each Move
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Useful for Fog of War or sitting across from your opponent
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoFlipTwoPlayer}
                  onClick={onToggleAutoFlipTwoPlayer}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    autoFlipTwoPlayer ? 'bg-emerald-700' : 'bg-stone-300 dark:bg-stone-600'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      autoFlipTwoPlayer ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {activeChoice === 'online' && (
            <div className="pt-1">
              <OnlineChessPanel
                authReady={authReady}
                user={firebaseUser}
                nickname={onlineNickname}
                onSaveNickname={onSaveNickname}
                onSignIn={onSignInGoogle}
                onSignInGuest={onSignInGuest}
                onSignOut={onSignOut}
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
                onClearError={onClearOnlineError}
                onCreateChallenge={onCreateOnlineChallenge}
                onJoinByCode={onJoinOnlineByCode}
                onAcceptChallenge={onAcceptOnlineChallenge}
                onCancelChallenge={onCancelOnlineChallenge}
                onOpenExistingGame={onOpenExistingOnlineGame}
                onLeaveActiveRoom={onLeaveActiveOnlineRoom}
                onRequestRematch={onRequestOnlineRematch}
                rematchRoom={rematchRoom}
                onAcceptDrawOffer={onAcceptOnlineDraw}
                onDeclineDrawOffer={onDeclineOnlineDraw}
                publicLobbiesEnabled={publicLobbiesEnabled}
                guestPlayEnabled={guestPlayEnabled}
                multiplayerFrozen={multiplayerFrozen}
                activeBan={activeBan}
              />
            </div>
          )}

          {activeChoice === 'lichess' && (
            <div className="pt-1">
              <LichessPanel
                auth={lichessAuth}
                authBusy={lichessAuthBusy}
                errorMsg={lichessError}
                canPkceLogin={canLichessPkce}
                onClearError={onClearLichessError}
                onStartPkceLogin={onStartLichessPkce}
                onConnectToken={onConnectLichessToken}
                onDisconnect={onDisconnectLichess}
                onRefreshLobby={onRefreshLichessLobby}
                activeGame={activeLichessGame}
                ongoingGames={lichessOngoingGames}
                challenges={lichessChallenges}
                isSeeking={isLichessSeeking}
                seekWaitSec={lichessSeekWaitSec}
                busy={lichessBusy}
                myColor={lichessMyColor}
                onStartSeek={onStartLichessSeek}
                onCancelSeek={onCancelLichessSeek}
                onChallengeUser={onChallengeLichessUser}
                onChallengeAi={onChallengeLichessAi}
                onAcceptChallenge={onAcceptLichessChallenge}
                onDeclineChallenge={onDeclineLichessChallenge}
                onCancelChallenge={onCancelLichessChallenge}
                onOpenGame={onOpenLichessGame}
                onLeaveActiveGame={onLeaveActiveLichessGame}
                onAcceptDraw={onAcceptLichessDraw}
                onDeclineDraw={onDeclineLichessDraw}
                onClaimVictory={onClaimLichessVictory}
              />
            </div>
          )}
        </section>

        {/* Right Column: Step 2 — Variant, Rules, Side, Time Control & Primary Start CTA */}
        <section className="lg:col-span-5 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-5 sm:p-6 space-y-5">
          {activeChoice === 'lichess' ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                  2. Board look &amp; fair play
                </h2>
                <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  Standard Rules
                </span>
              </div>

              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-stone-900/50 p-4 space-y-2.5 text-xs text-stone-600 dark:text-stone-300">
                <div className="font-semibold text-stone-900 dark:text-stone-100">
                  How Lichess Live works on SquareEight
                </div>
                <ul className="space-y-1.5 list-disc pl-4 leading-relaxed text-[11px]">
                  <li>
                    Your Lichess rating, clocks, moves, and player chat sync live with{' '}
                    <strong>Lichess.org</strong> servers.
                  </li>
                  <li>
                    Use <strong>Quick Match</strong> for Rapid &amp; Classical pool games, or{' '}
                    <strong>Bots &amp; AI / Challenge</strong> for 3+2 &amp; 5+0 Blitz.
                  </li>
                  <li>
                    SquareEight&apos;s own internal Elo stays untouched — official rating changes happen on your Lichess account.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <div className="space-y-1 text-[11px] leading-relaxed">
                  <div className="font-semibold">Fair-Play Mode Active During Games</div>
                  <p>
                    Stockfish Eval Bar, Move Hints, Undo, Live Coach, and Plan Line lock automatically during live Lichess games. Post-game Stockfish Analysis unlocks once the match ends.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
              2. Choose variant &amp; clock
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {featuredChessVariant &&
                featuredChessVariant !== 'none' &&
                GAME_VARIANTS.some((v) => v.id === featuredChessVariant) &&
                variant !== featuredChessVariant && (
                  <button
                    type="button"
                    onClick={() => handlePickVariant(featuredChessVariant as GameVariant)}
                    className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                  >
                    Event: {GAME_VARIANTS.find((v) => v.id === featuredChessVariant)?.shortLabel}
                  </button>
                )}
              <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                {activeVariantMeta.label}
              </span>
            </div>
          </div>

          {/* Variant Category Tabs */}
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 dark:bg-stone-900 p-1">
              {(
                [
                  { id: 'rules', label: 'Rules & Twists' },
                  { id: 'setups', label: '960 & Armies' },
                  { id: 'odds', label: 'Piece Odds' },
                ] as { id: VariantCategory; label: string }[]
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleChooseVariantCategory(cat.id)}
                  className={`rounded-lg py-1.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                    variantTab === cat.id
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {GAME_VARIANTS.filter((v) => v.category === variantTab).map((v) => {
                const active = variant === v.id;
                const isBomb = v.id === 'bomb';
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handlePickVariant(v.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      active
                        ? isBomb
                          ? 'border-amber-600 dark:border-amber-500 bg-amber-50/90 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200'
                          : 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                        : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {isBomb && (
                      <Flame
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-amber-600 dark:text-amber-400' : 'text-amber-500'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{v.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Live Selected Variant Rule Card */}
            <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-stone-900/50 p-3.5 space-y-2 text-xs text-stone-600 dark:text-stone-300">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-900 dark:text-stone-100">
                  {activeVariantMeta.label}
                </span>
                <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                  {activeVariantMeta.category === 'rules'
                    ? 'Variant Rules'
                    : activeVariantMeta.category === 'setups'
                      ? 'Custom Setup'
                      : 'Handicap'}
                </span>
              </div>
              <p className="leading-relaxed">{activeVariantMeta.description}</p>

              {(variant === 'shuffle960' ||
                variant === 'double-960' ||
                (variant === 'crazyhouse' && crazyhouseSetup === '960')) && (
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Castling is enabled whenever a side’s King begins on the e-file.
                </p>
              )}

              {variant === 'crazyhouse' && (
                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-800 space-y-1.5">
                  <div className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Crazyhouse Starting Layout
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'classic', label: 'Classic' },
                        { id: '960', label: '960 Setup' },
                        { id: 'starter', label: '+B·N·P Drop' },
                      ] as { id: CrazyhouseSetupMode; label: string }[]
                    ).map((modeOpt) => {
                      const active = crazyhouseSetup === modeOpt.id;
                      return (
                        <button
                          key={modeOpt.id}
                          type="button"
                          onClick={() => onSelectCrazyhouseSetup(modeOpt.id)}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-700 text-white'
                              : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                          }`}
                        >
                          {modeOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Play As (Side) */}
          {activeChoice !== 'two-player' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  Your Pieces
                </span>
                <span className="font-mono text-stone-500 dark:text-stone-400">
                  {sideChoice === 'w' ? 'White' : sideChoice === 'b' ? 'Black' : 'Random'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 p-1">
                {(
                  [
                    { id: 'w', label: 'White' },
                    { id: 'random', label: 'Random' },
                    { id: 'b', label: 'Black' },
                  ] as { id: SideChoice; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectSide(opt.id)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      sideChoice === opt.id
                        ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Time Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-300">
                <Clock className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                <span>Time Control</span>
              </span>
              <span className="font-mono text-stone-500 dark:text-stone-400">
                {selectedTc.label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => onSelectTimeControl(tc.id)}
                  className={`rounded-lg border px-2 py-2 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                    timeControlId === tc.id
                      ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {tc.shortLabel}
                </button>
              ))}
            </div>
          </div>
            </>
          )}

          {/* Collapsible Board & Piece Appearance */}
          <div className="border-t border-stone-200/80 dark:border-stone-800/80 pt-3">
            <button
              type="button"
              onClick={() => setShowAppearance((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Board &amp; Pieces ({BOARD_SWATCHES.find((b) => b.id === boardTheme)?.label ?? boardTheme} · {pieceSet})
                </span>
              </span>
              {showAppearance ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            {showAppearance && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {BOARD_SWATCHES.map((item) => {
                    const unlocked = isItemUnlocked(arcadeState, 'chess-board', item.id);
                    const unlockDef = ARCADE_UNLOCKABLES.find(
                      (u) => u.category === 'chess-board' && u.targetId === item.id
                    );
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectBoardTheme(item.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          boardTheme === item.id
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-stone-900 dark:text-stone-100'
                            : unlocked
                              ? 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-800'
                              : 'border-stone-200 dark:border-stone-800 text-stone-400 dark:text-stone-500 hover:bg-stone-50 dark:hover:bg-stone-800'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-block h-3 w-3 rounded-xs border border-stone-400/50"
                          style={{
                            background: `linear-gradient(135deg, ${item.light} 50%, ${item.dark} 50%)`,
                          }}
                        />
                        <span>{item.label}</span>
                        {!unlocked && unlockDef && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-600 dark:text-amber-400 tabular-nums">
                            <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                            {unlockDef.costXp}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {boardUnlockNotice && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    {boardUnlockNotice}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Piece Set
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'classic', label: 'Classic' },
                        { id: 'neo', label: 'Neo' },
                        { id: 'pixel', label: 'Pixel' },
                      ] as { id: PieceSet; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelectPieceSet(opt.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          pieceSet === opt.id
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-stone-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Single Primary Focal Launch CTA */}
          {activeChoice === 'lichess' ? (
            activeLichessGame ? (
              <button
                type="button"
                onClick={() => onOpenLichessGame(activeLichessGame.gameId)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-3.5 px-5 text-sm font-semibold text-white shadow-xs transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Open Active Lichess Game</span>
              </button>
            ) : (
              <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-3.5 flex items-center gap-2.5 text-xs text-stone-600 dark:text-stone-300">
                <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  {lichessAuth
                    ? 'Use Quick Match, Bots & AI, or Challenge a friend on the left to launch a live Lichess board.'
                    : 'Connect your Lichess account or follow the 3-step guide on the left to get started.'}
                </span>
              </div>
            )
          ) : activeChoice !== 'online' ? (
            <button
              type="button"
              onClick={onStartMatch}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-3.5 px-5 text-sm font-semibold text-white shadow-xs transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>
                {variant === 'bomb'
                  ? 'Start Bomb Chess Match'
                  : `Start ${activeVariantMeta.shortLabel} Match`}
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-3.5 flex items-center gap-2.5 text-xs text-stone-600 dark:text-stone-300">
              <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Your selected variant ({activeVariantMeta.label}) and clock ({selectedTc.shortLabel}) will apply when you create an invite or post an open challenge.
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
