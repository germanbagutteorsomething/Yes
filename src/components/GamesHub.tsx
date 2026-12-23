import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowRight,
  Award,
  Blocks,
  CarFront,
  Check,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  Crosshair,
  Crown,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  Gift,
  LayoutGrid,
  Lock,
  Moon,
  Mountain,
  Palette,
  Play,
  Rocket,
  Settings,
  Shield,
  ShieldCheck,
  Snowflake,
  Spade,
  Sparkles,
  Sun,
  Swords,
  Target,
  TrainFront,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import autobahnHubCover from '../assets/images/autobahn_hub_cover_1797629271155.jpg';
import brawlHubCover from '../assets/images/brawl_hub_cover_1796466624132.jpg';
import chessHubCover from '../assets/images/chess_hub_cover_1795596698719.jpg';
import driftHubCover from '../assets/images/drift_hub_cover_1796031487396.jpg';
import heistHubCover from '../assets/images/heist_hub_cover_1795769785788.jpg';
import hookshotHubCover from '../assets/images/hookshot_hub_cover_1797628799144.jpg';
import poolHubCover from '../assets/images/pool_hub_cover_1795612322722.jpg';
import sketchHubCover from '../assets/images/sketch_hub_cover_1796910966725.jpg';
import skiHubCover from '../assets/images/ski_hub_cover_1795596698560.jpg';
import { DRIFT_TRACKS } from '../data/driftTracks';
import { SKI_MAPS } from '../data/skiMaps';
import { staffStatusToBadge, type AdminUserStatus } from '../engine/adminService';
import type { AdminControlledGameId, AdminFeaturedGame } from '../types/admin';
import { StaffBadge, getStaffAvatarClasses, getStaffTileClasses } from './StaffBadge';
import {
  ARCADE_UNLOCKABLES,
  getBadgeTier,
  getRankLevel,
  TIERED_BADGES,
  type ArcadeGameId,
  type BadgeTier,
  type DailyChallengeMetric,
  type StoredArcadeState,
  type TieredBadgeDefinition,
} from '../types/arcade';
import { GAME_VARIANTS, type AppView } from '../types/chess';
import type { SkiMapId } from '../types/ski';
import {
  ARCADE_XP_CHANGED_EVENT,
  equipArcadeCosmetic,
  getChallengeMetricValue,
  getDailyChallenges,
  getGameLabel,
  hasRedeemedPromoCode,
  loadArcadeState,
  redeemPromoCode,
  syncBonusAdminQuest,
  unlockArcadeItem,
} from '../utils/arcadeProgress';
import {
  loadAutobahnProgress,
  loadBatCaveProgress,
  loadBlockBlastProgress,
  loadBrickBlitzProgress,
  loadCasinoProgress,
  loadDinoRunnerProgress,
  loadCrownClashProgress,
  loadMetroDashProgress,
  loadPixelpfadProgress,
  loadBrawlProgress,
  loadChessElo,
  loadCompletedEndgames,
  loadDefeatedBots,
  loadDefeatedLevels,
  loadDriftProgress,
  loadHeistProgress,
  loadHookshotProgress,
  loadPuzzleState,
  loadRefereeProgress,
  loadSavedMatches,
  loadSketchProgress,
  loadSkiProgress,
  loadStrikerProgress,
  ACCENT_COLOR_PRESETS,
  type AccentColor,
} from '../utils/storage';
import type { PrefetchableGameKey } from '../utils/lazyChunks';
import { ProgressiveCoverImage } from './LoadingScreen';
import { PWAInstallButton } from './PWAInstallButton';

interface BonusQuestConfig {
  enabled: boolean;
  title: string;
  description: string;
  game: AdminControlledGameId;
  metric: DailyChallengeMetric;
  target: number;
  rewardXp: number;
}

interface PromoDropConfig {
  active: boolean;
  code: string;
  rewardXp: number;
}

interface GamesHubProps {
  onSelectChess: (chessView?: AppView) => void;
  onSelectSki: (mapId?: SkiMapId) => void;
  onSelectPool: () => void;
  onSelectHeist: () => void;
  onSelectDrift: () => void;
  onSelectBrawl: () => void;
  onSelectStriker: () => void;
  onSelectReferee: () => void;
  onSelectSketch: () => void;
  onSelectHookshot: () => void;
  onSelectAutobahn: () => void;
  onSelectBatCave: () => void;
  onSelectBlockBlast: () => void;
  onSelectBrickBlitz: () => void;
  onSelectDinoRunner: () => void;
  onSelectPixelpfad: () => void;
  onSelectMetroDash: () => void;
  onSelectCrownClash: () => void;
  onSelectCasino: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  accentColor?: AccentColor;
  onChangeAccentColor?: (color: AccentColor) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  disabledGames?: AdminControlledGameId[];
  featuredSpotlight?: AdminFeaturedGame;
  featuredChessVariant?: string;
  featuredDriftTrackId?: string;
  featuredSkiMapId?: string;
  xpMultiplier?: number;
  bonusQuest?: BonusQuestConfig;
  promoDrop?: PromoDropConfig;
  isAdminUser?: boolean;
  adminStatus?: AdminUserStatus | null;
  onOpenAdmin?: () => void;
  onOpenReport?: () => void;
  onOpenLeaderboards?: () => void;
  playerNickname?: string;
  needsNicknameSetup?: boolean;
  onSaveNickname?: (name: string) => Promise<string>;
  onPrefetchGame?: (key: PrefetchableGameKey) => void;
}

type SpotlightId = 'drift' | 'chess' | 'ski' | 'pool' | 'heist' | 'brawl' | 'striker' | 'referee' | 'sketch' | 'hookshot' | 'autobahn' | 'batcave' | 'blockblast' | 'brickblitz' | 'dinorunner' | 'pixelpfad' | 'metrodash' | 'crownclash' | 'casino';

export const GamesHub: React.FC<GamesHubProps> = ({
  onSelectChess,
  onSelectSki,
  onSelectPool,
  onSelectHeist,
  onSelectDrift,
  onSelectBrawl,
  onSelectStriker,
  onSelectReferee,
  onSelectSketch,
  onSelectHookshot,
  onSelectAutobahn,
  onSelectBatCave,
  onSelectBlockBlast,
  onSelectBrickBlitz,
  onSelectDinoRunner,
  onSelectPixelpfad,
  onSelectMetroDash,
  onSelectCrownClash,
  onSelectCasino,
  darkMode,
  onToggleDarkMode,
  accentColor = 'emerald',
  onChangeAccentColor,
  soundEnabled,
  onToggleSound,
  onOpenSettings,
  disabledGames = [],
  featuredSpotlight = 'default',
  featuredChessVariant = 'none',
  featuredDriftTrackId = '',
  featuredSkiMapId = '',
  xpMultiplier = 1,
  bonusQuest,
  promoDrop,
  isAdminUser = false,
  adminStatus = null,
  onOpenAdmin,
  onOpenReport,
  onOpenLeaderboards,
  playerNickname = 'Player',
  needsNicknameSetup = false,
  onSaveNickname,
  onPrefetchGame,
}) => {
  const myStaffBadge = useMemo(() => {
    if (adminStatus?.isAdmin) return staffStatusToBadge('self', adminStatus);
    if (isAdminUser) {
      return {
        uid: 'self',
        role: 'moderator' as const,
        roleName: 'Admin',
        color: 'emerald' as const,
        visibility: 'public' as const,
        updatedAtMs: 0,
      };
    }
    return null;
  }, [adminStatus, isAdminUser]);
  const [spotlightId, setSpotlightId] = useState<SpotlightId>(
    featuredSpotlight !== 'default' ? featuredSpotlight : 'metrodash'
  );
  const [imgErrors, setImgErrors] = useState<Record<SpotlightId, boolean>>({
    drift: false,
    chess: false,
    ski: false,
    pool: false,
    heist: false,
    brawl: false,
    striker: true,
    referee: true,
    sketch: false,
    hookshot: false,
    autobahn: false,
    batcave: true,
    blockblast: true,
    brickblitz: true,
    dinorunner: true,
    pixelpfad: true,
    metrodash: true,
    crownclash: false,
    casino: true,
  });
  const [arcade, setArcade] = useState<StoredArcadeState>(() => loadArcadeState());
  const [lockerFilter, setLockerFilter] = useState<'all' | 'fx-titles' | ArcadeGameId>('all');
  const [unlockFeedback, setUnlockFeedback] = useState<string | null>(null);
  const [badgesModalOpen, setBadgesModalOpen] = useState<boolean>(false);
  const [badgeFilter, setBadgeFilter] = useState<'all' | TieredBadgeDefinition['category']>('all');
  const [promoInput, setPromoInput] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState<string>('');
  const [nicknameSaving, setNicknameSaving] = useState<boolean>(false);
  const [nicknameSavedToast, setNicknameSavedToast] = useState<string | null>(null);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [accentPickerOpen, setAccentPickerOpen] = useState<boolean>(false);
  const [bonusQuestStatus, setBonusQuestStatus] = useState<{
    current: number;
    completed: boolean;
  } | null>(null);

  useEffect(() => {
    if (
      featuredSpotlight &&
      featuredSpotlight !== 'default' &&
      (isAdminUser || !disabledGames.includes(featuredSpotlight as AdminControlledGameId))
    ) {
      setSpotlightId(featuredSpotlight);
    }
  }, [featuredSpotlight, disabledGames, isAdminUser]);

  useEffect(() => {
    if (
      lockerFilter !== 'all' &&
      lockerFilter !== 'fx-titles' &&
      !isAdminUser &&
      disabledGames.includes(lockerFilter as AdminControlledGameId)
    ) {
      setLockerFilter('all');
    }
  }, [lockerFilter, disabledGames, isAdminUser]);

  useEffect(() => {
    const refreshArcade = () => {
      setArcade(loadArcadeState());
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'squareeight_arcade_v1') {
        refreshArcade();
      }
    };
    window.addEventListener(ARCADE_XP_CHANGED_EVENT, refreshArcade);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(ARCADE_XP_CHANGED_EVENT, refreshArcade);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!bonusQuest || !bonusQuest.enabled || !bonusQuest.title.trim()) {
      setBonusQuestStatus(null);
      return;
    }
    const res = syncBonusAdminQuest(bonusQuest);
    setArcade(res.state);
    setBonusQuestStatus({ current: res.current, completed: res.completed });
  }, [
    bonusQuest?.enabled,
    bonusQuest?.title,
    bonusQuest?.metric,
    bonusQuest?.target,
    bonusQuest?.rewardXp,
  ]);

  const markImgError = (id: SpotlightId) => {
    setImgErrors((prev) => ({ ...prev, [id]: true }));
  };

  const dailyChallenges = useMemo(() => getDailyChallenges(arcade.dailyDateKey), [arcade.dailyDateKey]);

  const summary = useMemo(() => {
    const matches = loadSavedMatches();
    const puzzles = loadPuzzleState();
    const endgames = loadCompletedEndgames();
    const bots = loadDefeatedBots();
    const levels = loadDefeatedLevels();
    const ski = loadSkiProgress();
    const heist = loadHeistProgress();
    const drift = loadDriftProgress();
    const brawl = loadBrawlProgress();
    const striker = loadStrikerProgress();
    const referee = loadRefereeProgress();
    const sketch = loadSketchProgress();
    const hookshot = loadHookshotProgress();
    const autobahn = loadAutobahnProgress();
    const batcave = loadBatCaveProgress();
    const blockblast = loadBlockBlastProgress();
    const brickblitz = loadBrickBlitzProgress();
    const dinorunner = loadDinoRunnerProgress();
    const pixelpfad = loadPixelpfadProgress();
    const metrodash = loadMetroDashProgress();
    const crownclash = loadCrownClashProgress();
    const casino = loadCasinoProgress();
    const chessElo = loadChessElo();

    let bestDriftScore = 0;
    let totalDriftRuns = 0;
    for (const tr of DRIFT_TRACKS) {
      const rec = drift.records[tr.id];
      if (rec) {
        if (rec.bestDriftScore > bestDriftScore) bestDriftScore = rec.bestDriftScore;
        totalDriftRuns += rec.runsCompleted;
      }
    }

    let bestSkiScore = 0;
    let totalSkiRuns = 0;
    let skiMedalsEarned = 0;
    for (const m of SKI_MAPS) {
      const rec = ski.records[m.id];
      if (rec) {
        if (rec.bestScore > bestSkiScore) bestSkiScore = rec.bestScore;
        totalSkiRuns += rec.runsCompleted;
        if (rec.bestMedal && rec.bestMedal !== 'none') skiMedalsEarned += 1;
      }
    }

    return {
      matchesCount: matches.length,
      puzzlesSolved: puzzles.solvedIds.length,
      puzzleBestStreak: puzzles.bestStreak,
      puzzleTacticalRating: puzzles.tacticalRating ?? 1200,
      endgamesDone: endgames.length,
      opponentsBeat: bots.length + levels.length,
      bestSkiScore,
      totalSkiRuns,
      skiMedalsEarned,
      skiRecords: ski.records,
      heist,
      bestDriftScore,
      totalDriftRuns,
      brawl,
      striker,
      referee,
      sketch,
      hookshot,
      autobahn,
      batcave,
      blockblast,
      brickblitz,
      dinorunner,
      pixelpfad,
      metrodash,
      crownclash,
      casino,
      chessElo,
    };
  }, []);

  const rankInfo = useMemo(() => getRankLevel(arcade.lifetimeXp), [arcade.lifetimeXp]);

  const badgeItems = useMemo(() => {
    const getMetric = (id: string): number => {
      switch (id) {
        case 'puzzle-solver':
          return Math.max(summary.puzzlesSolved, arcade.lifetimeCounters?.puzzlesSolved ?? 0);
        case 'puzzle-streak':
          return summary.puzzleBestStreak;
        case 'puzzle-rush':
          return arcade.puzzleRushBestScore;
        case 'chess-victor':
          return Math.max(summary.chessElo.wins, arcade.lifetimeCounters?.chessWins ?? 0);
        case 'brilliant-mind':
          return arcade.lifetimeCounters?.brilliantMoves ?? 0;
        case 'variant-explorer':
          return arcade.lifetimeCounters?.variantsPlayed?.length ?? 0;
        case 'daily-grind':
          return arcade.totalChallengesClaimed;
        case 'streak-keeper':
          return Math.max(arcade.streakDays, arcade.bestStreakDays);
        case 'xp-collector':
          return arcade.lifetimeXp;
        case 'shop-patron':
          return arcade.unlockedIds.length;
        case 'ski-carver':
          return Math.max(summary.skiMedalsEarned, arcade.lifetimeCounters?.skiMedals ?? 0);
        case 'pool-shark':
          return Math.max(arcade.poolStats.wins, arcade.lifetimeCounters?.poolWins ?? 0);
        case 'gt-drifter':
          return Math.max(summary.bestDriftScore, arcade.lifetimeCounters?.driftBestScore ?? 0);
        case 'heist-master':
          return Math.max(summary.heist.bestCash, arcade.lifetimeCounters?.heistBestCash ?? 0);
        case 'brawl-brawler':
          return Math.max(summary.brawl.totalKos, arcade.lifetimeCounters?.brawlKos ?? 0);
        case 'striker-ace':
          return Math.max(summary.striker.goalsScored, arcade.lifetimeCounters?.strikerGoals ?? 0);
        case 'referee-whistle':
          return Math.max(summary.referee.correctDecisions, arcade.lifetimeCounters?.refereeAccurateCalls ?? 0);
        case 'sketch-artist':
          return Math.max(summary.sketch.wordsGuessed, arcade.lifetimeCounters?.sketchGuesses ?? 0);
        case 'hookshot-courier':
          return Math.max(summary.hookshot.deliveriesCompleted, arcade.lifetimeCounters?.hookshotDeliveries ?? 0);
        case 'autobahn-driver':
          return Math.max(summary.autobahn.questsCompleted, arcade.lifetimeCounters?.autobahnQuests ?? 0);
        case 'batcave-pilot':
          return Math.max(summary.batcave.bestScore, arcade.lifetimeCounters?.batcaveBestScore ?? 0);
        case 'blockblast-master':
          return Math.max(summary.blockblast.totalLinesCleared, arcade.lifetimeCounters?.blockblastLines ?? 0);
        case 'brickblitz-breaker':
          return Math.max(summary.brickblitz.totalBricksBroken, arcade.lifetimeCounters?.brickblitzBricks ?? 0);
        case 'dinorunner-sprinter':
          return Math.max(summary.dinorunner.bestScore, arcade.lifetimeCounters?.dinorunnerBestScore ?? 0);
        case 'casino-highroller':
          return Math.max(summary.casino.bestWin, arcade.lifetimeCounters?.casinoBestWin ?? 0);
        default:
          return 0;
      }
    };
    return TIERED_BADGES.map((def) => {
      const value = getMetric(def.id);
      const tierState = getBadgeTier(value, def.thresholds);
      return { def, value, ...tierState };
    });
  }, [arcade, summary]);

  const unlockedBadgeCount = useMemo(
    () => badgeItems.filter((b) => b.tier !== 'none').length,
    [badgeItems]
  );

  const spotlightGames: Record<
    SpotlightId,
    {
      id: SpotlightId;
      shortLabel: string;
      title: string;
      kicker: string;
      hook: string;
      ctaLabel: string;
      cover: string;
      alt: string;
      fallbackGradient: string;
      icon: React.ReactNode;
      onLaunch: () => void;
    }
  > = {
    drift: {
      id: 'drift',
      shortLabel: 'Apex GT',
      title: 'Apex GT Racing 3D',
      kicker: `3D GT Racing · ${DRIFT_TRACKS.length} Circuits · Online P2P 1v1`,
      hook: 'Slipstream smart rivals at 200 mph, drop into cockpit view, or challenge a friend live with a room code.',
      ctaLabel: 'Race Apex GT 3D',
      cover: driftHubCover,
      alt: 'Emerald GT3 supercar racing through a sunset coastal circuit',
      fallbackGradient: 'from-emerald-950 via-stone-900 to-stone-950',
      icon: <Gauge className="w-12 h-12 text-emerald-300 opacity-75" aria-hidden="true" />,
      onLaunch: onSelectDrift,
    },
    chess: {
      id: 'chess',
      shortLabel: 'Chess',
      title: 'SquareEight Chess',
      kicker: `${summary.chessElo.rating} Elo · 10 Stockfish Levels · 17 Variants`,
      hook: 'Challenge calibrated Stockfish opponents, detonate 3×3 captures in Bomb Chess, or train tactics in 3-minute Puzzle Rush.',
      ctaLabel: 'Play SquareEight Chess',
      cover: chessHubCover,
      alt: 'Tournament wooden and emerald chessboard mid-game',
      fallbackGradient: 'from-emerald-950 via-stone-900 to-stone-950',
      icon: <Swords className="w-12 h-12 text-emerald-300 opacity-75" aria-hidden="true" />,
      onLaunch: () => onSelectChess('play'),
    },
    ski: {
      id: 'ski',
      shortLabel: 'Cork7 Ski',
      title: 'Cork7 Alpine Ski',
      kicker: `3D Freestyle · ${SKI_MAPS.length} Alpine Runs · Ghost Replays`,
      hook: 'Carve sunlit alpine chutes, race your Personal Best ghost, and stomp Cork 720 rail combos down the mountain.',
      ctaLabel: 'Open Ski Lodge',
      cover: skiHubCover,
      alt: 'Freestyle skier performing an airborne cork grab over a sunlit alpine park',
      fallbackGradient: 'from-sky-950 via-stone-900 to-stone-950',
      icon: <Mountain className="w-12 h-12 text-sky-300 opacity-75" aria-hidden="true" />,
      onLaunch: () => onSelectSki(),
    },
    pool: {
      id: 'pool',
      shortLabel: 'Pool 2.0',
      title: 'Pool 2.0 Billiards',
      kicker: '8-Ball & 9-Ball · Trick Shots · Live Online Tables',
      hook: 'Line up clean bank shots with full cue English spin, clear trick shot puzzles, or challenge friends online.',
      ctaLabel: 'Play Pool 2.0',
      cover: poolHubCover,
      alt: 'Overhead emerald felt 8-Ball billiard table with racked balls and wooden cue',
      fallbackGradient: 'from-emerald-900 via-stone-900 to-stone-950',
      icon: <CircleDot className="w-12 h-12 text-emerald-300 opacity-75" aria-hidden="true" />,
      onLaunch: onSelectPool,
    },
    heist: {
      id: 'heist',
      shortLabel: 'Metro Heist',
      title: 'Metro Heist 3D',
      kicker: '3D Action · 4 Weapons · 5-Star Police Chase',
      hook: 'Pull off downtown vault jobs, grab a muscle car, and outdrive escalating 5-star police units across the city.',
      ctaLabel: 'Play Metro Heist',
      cover: heistHubCover,
      alt: 'Crimson getaway muscle car escaping police cruisers past a neon city bank',
      fallbackGradient: 'from-rose-950 via-stone-900 to-stone-950',
      icon: <Crosshair className="w-12 h-12 text-rose-300 opacity-75" aria-hidden="true" />,
      onLaunch: onSelectHeist,
    },
    brawl: {
      id: 'brawl',
      shortLabel: 'Brawl',
      title: 'Skybound Brawl',
      kicker: '2D Platform Fighter · 8 Fighters · Calibrated AI Bots',
      hook: 'Chain aerial combos, charge Ultimate finishers, and knock smart bots off 7 dynamic stages in 1v1, FFA, Arcade Boss Rush, or King of the Hill.',
      ctaLabel: 'Play Skybound Brawl',
      cover: brawlHubCover,
      alt: 'Armored blade warrior clashing with a lightning striker over floating sky temple platforms',
      fallbackGradient: 'from-emerald-950 via-amber-950 to-stone-950',
      icon: <Zap className="w-12 h-12 text-amber-300 opacity-75" aria-hidden="true" />,
      onLaunch: onSelectBrawl,
    },
    striker: {
      id: 'striker',
      shortLabel: 'Striker 3D',
      title: 'Striker Shootout 3D',
      kicker: '3D Flick-to-Curve Soccer · Penalty Duel · Free-Kick Wall',
      hook: 'Bend unstoppable curlers past diving keepers, nail top-bins rings around defender walls, or play local 2P Keeper vs Striker.',
      ctaLabel: 'Play Striker 3D',
      cover: '',
      alt: 'Floodlit 3D soccer stadium penalty box with curved shot into top corner',
      fallbackGradient: 'from-emerald-950 via-teal-950 to-stone-950',
      icon: <Target className="w-12 h-12 text-emerald-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectStriker,
    },
    referee: {
      id: 'referee',
      shortLabel: 'Referee Sim',
      title: 'Pitch Official: Referee Sim 3D',
      kicker: '3D Stadium · 22 Articulated Players · 3D VAR Laser Replay',
      hook: 'Patrol the 3D pitch, blow the whistle, play advantage, raise yellow or red cards, inspect 3D VAR offside lasers, and earn S+ grades.',
      ctaLabel: 'Play Referee Sim 3D',
      cover: '',
      alt: '3D stadium soccer pitch with calibrated VAR offside laser walls and referee cards',
      fallbackGradient: 'from-stone-900 via-emerald-950 to-stone-950',
      icon: <ClipboardCheck className="w-12 h-12 text-amber-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectReferee,
    },
    sketch: {
      id: 'sketch',
      shortLabel: 'SketchRush',
      title: 'SketchRush Online',
      kicker: 'Online Party Draw & Guess · 2–8 Players · Live Studio Canvas',
      hook: 'Sketch secret prompts in real time with brushes, flood fill, and shapes while friends race the clock to guess first.',
      ctaLabel: 'Play SketchRush Online',
      cover: sketchHubCover,
      alt: 'Sunlit digital artist studio desk with colorful marker brushstrokes and sketchbook',
      fallbackGradient: 'from-amber-950 via-stone-900 to-emerald-950',
      icon: <Palette className="w-12 h-12 text-amber-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectSketch,
    },
    hookshot: {
      id: 'hookshot',
      shortLabel: 'Hookshot',
      title: 'Hookshot Courier',
      kicker: '2D Rooftop Swing · 10 Districts · 4 Speedrun Trials · Level Editor',
      hook: 'Grapple brass rooftop anchors, race 4 dedicated speedrun trials, build courses in the Level Editor, and chase your ghost.',
      ctaLabel: 'Play Hookshot Courier',
      cover: hookshotHubCover,
      alt: 'Rooftop courier in emerald jacket and amber scarf swinging on a brass grappling hook across sunlit terracotta rooftops',
      fallbackGradient: 'from-amber-950 via-emerald-950 to-stone-950',
      icon: <Anchor className="w-12 h-12 text-amber-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectHookshot,
    },
    autobahn: {
      id: 'autobahn',
      shortLabel: 'Autobahn',
      title: 'Autobahn Sim',
      kicker: 'First-Person Cockpit · German A8 · Auto & Manual',
      hook: 'Drive Germany’s unrestricted Autobahn through the Black Forest, Fachwerkstadt, and Alps with Polizei & ambulances, radio stations, side quests, and 5 cars.',
      ctaLabel: 'Drive Autobahn Sim',
      cover: autobahnHubCover,
      alt: 'First-person sports car cockpit driving on the German A8 Autobahn beside a Polizei cruiser with Alps and wind turbines ahead',
      fallbackGradient: 'from-slate-900 via-blue-950 to-amber-950',
      icon: <CarFront className="w-12 h-12 text-amber-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectAutobahn,
    },
    batcave: {
      id: 'batcave',
      shortLabel: 'Bat Cave',
      title: 'Bat Cave',
      kicker: '2D Cavern Flight · Crystal Orbs · Speed Scaling',
      hook: 'Steuere deine Fledermaus durch enge Stalaktiten, schwebende Felsen und bewegliche Tore. Mit jedem Punkt steigt dein Tempo!',
      ctaLabel: 'Play Bat Cave',
      cover: '',
      alt: 'Purple bat flying through a dark crystal cavern with amber echo orbs',
      fallbackGradient: 'from-[#070A12] via-[#1B133A] to-[#0E172A]',
      icon: <Moon className="w-12 h-12 text-purple-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectBatCave,
    },
    blockblast: {
      id: 'blockblast',
      shortLabel: 'Block Blast',
      title: 'Block Blast',
      kicker: '8×8 Gem Grid · Combos · All Clear Bonus',
      hook: 'Ziehe bunte Block-Formen auf das 8×8-Raster, räume volle Reihen & Spalten ab und jage hohe Combo-Multiplikatoren!',
      ctaLabel: 'Play Block Blast',
      cover: '',
      alt: 'Colorful gem blocks arranged on a dark 8x8 Block Blast puzzle grid',
      fallbackGradient: 'from-[#0B111C] via-[#162033] to-[#1E1B2E]',
      icon: <LayoutGrid className="w-12 h-12 text-orange-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectBlockBlast,
    },
    brickblitz: {
      id: 'brickblitz',
      shortLabel: 'Brick Blitz',
      title: 'Brick Blitz',
      kicker: '12 Handbuilt Levels · 8 Power-Ups · Endlos',
      hook: 'Zerschlage bunte Steinmauern, Gold- & Power-Up-Blöcke mit Feuerball, Laser-Kanone, Multiball und Energieschild!',
      ctaLabel: 'Play Brick Blitz',
      cover: '',
      alt: 'Brick Blitz arena with colorful layered bricks, laser paddle, and glowing ball trail',
      fallbackGradient: 'from-[#070B14] via-[#0E1E38] to-[#1E1B2E]',
      icon: <Blocks className="w-12 h-12 text-sky-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectBrickBlitz,
    },
    dinorunner: {
      id: 'dinorunner',
      shortLabel: 'Dino Runner',
      title: 'Dino Runner',
      kicker: 'Pixel Endless Runner · T-Rex · Flieger · Rakete',
      hook: 'Springe über Kakteen, Türme und Kristalle, ducke dich unter Ballons & Asteroiden weg und knacke den Highscore!',
      ctaLabel: 'Play Dino Runner',
      cover: '',
      alt: 'Pixel art endless runner with T-Rex, biplane, and rocket skins under a starry night sky',
      fallbackGradient: 'from-[#0B1021] via-[#12263A] to-[#0E2F28]',
      icon: <Rocket className="w-12 h-12 text-emerald-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectDinoRunner,
    },
    pixelpfad: {
      id: 'pixelpfad',
      shortLabel: 'Pixelpfad',
      title: 'Pixelpfad',
      kicker: '2D Pixelart Jump’n’Run · 4 Welten · Touch-Steuerung',
      hook: 'Laufe und springe mit Lumo durch Grasland, Höhle, Wüste und Eiswelt, sammle Münzen & Power-ups und finde geheime Bonusräume!',
      ctaLabel: 'Pixelpfad spielen',
      cover: '',
      alt: 'Pixelpfad 2D pixel art platformer with sunlit meadow, hero Lumo, coins, and goal flag',
      fallbackGradient: 'from-[#1D6FA8] via-[#2C9C5F] to-[#134E3A]',
      icon: <Mountain className="w-12 h-12 text-amber-300 opacity-90" aria-hidden="true" />,
      onLaunch: onSelectPixelpfad,
    },
    metrodash: {
      id: 'metrodash',
      shortLabel: 'Metro Dash',
      title: 'Metro Dash 3D',
      kicker: '3D Endless Runner · 3 Gleise · Hoverboards & Skins',
      hook: 'Weiche rasenden Zügen aus, laufe über Zugdächer, sammle Münzen, Magnet & Jetpack und schalte 5 Runner-Skins frei!',
      ctaLabel: 'Metro Dash spielen',
      cover: '',
      alt: 'Metro Dash 3D endless subway runner with sunlit tracks, approaching train, coins, and city skyline',
      fallbackGradient: 'from-[#0284C7] via-[#0EA5E9] to-[#065F46]',
      icon: <TrainFront className="w-12 h-12 text-amber-300 opacity-95" aria-hidden="true" />,
      onLaunch: onSelectMetroDash,
    },
    crownclash: {
      id: 'crownclash',
      shortLabel: 'Crown Clash',
      title: 'Crown Clash',
      kicker: 'Echtzeit-Kartenkampf · 12 Karten · 4 Arenen',
      hook: 'Baue dein 8-Karten-Deck, setze Ritter, Riese, Drache, Feuerball & Zap mit Elixier ein und zerstöre die feindlichen Kronentürme!',
      ctaLabel: 'Crown Clash spielen',
      cover: '/src/assets/images/crown_clash_banner_1798037988248.jpg',
      alt: 'Crown Clash sunlit medieval royal battle arena with two bridges over a river and blue vs red castle towers',
      fallbackGradient: 'from-[#1e3a8a] via-[#15803d] to-[#7c2d12]',
      icon: <Crown className="w-12 h-12 text-amber-300 opacity-95" aria-hidden="true" />,
      onLaunch: onSelectCrownClash,
    },
    casino: {
      id: 'casino',
      shortLabel: 'Grand Salon',
      title: 'Grand Salon Casino',
      kicker: 'Spielautomat · Blackjack · Europäisches Roulette',
      hook: 'Spiele im dunklen Salon mit 5-Minuten-Tagen, +67 %-Tagesziel, Web-Audio-Effekten, Live-Verlauf und Spielgeld-Rekorden.',
      ctaLabel: 'Play Grand Salon',
      cover: '',
      alt: 'Grand Salon Casino with emerald felt, brushed gold roulette wheel, cards, and lucky 7 slot reels',
      fallbackGradient: 'from-[#0B0D0F] via-[#0F422E] to-[#1D1812]',
      icon: <Spade className="w-12 h-12 text-amber-300 opacity-85" aria-hidden="true" />,
      onLaunch: onSelectCasino,
    },
  };

  const isGameOffline = (id: SpotlightId) =>
    disabledGames.includes(id as AdminControlledGameId);
  const isGameHidden = (id: SpotlightId) => isGameOffline(id) && !isAdminUser;
  const allSpotlightIds: SpotlightId[] = [
    'crownclash', 'metrodash', 'pixelpfad', 'casino', 'dinorunner',
    'brickblitz', 'blockblast', 'batcave', 'autobahn', 'hookshot',
    'sketch', 'referee', 'striker', 'drift', 'brawl', 'chess', 'ski', 'pool', 'heist'
  ];
  const visibleSpotlightIds = useMemo(
    () => allSpotlightIds.filter((id) => !isGameOffline(id) || isAdminUser),
    [disabledGames, isAdminUser]
  );
  const totalGamesCount = visibleSpotlightIds.length;
  const hasVisibleGames = totalGamesCount > 0;
  const resolvedSpotlightId = visibleSpotlightIds.includes(spotlightId)
    ? spotlightId
    : (visibleSpotlightIds[0] ?? 'chess');
  const activeSpotlight = spotlightGames[resolvedSpotlightId];
  const spotlightOffline = isGameOffline(activeSpotlight.id);

  const visibleDailyChallenges = useMemo(
    () => dailyChallenges.filter((ch) => !isGameHidden(ch.game)),
    [dailyChallenges, disabledGames, isAdminUser]
  );
  const completedChallengeCount = useMemo(() => {
    return visibleDailyChallenges.filter((ch) => {
      const current = getChallengeMetricValue(arcade.dailyCounters, ch.metric);
      return arcade.claimedChallengeIds.includes(ch.id) || current >= ch.target;
    }).length;
  }, [arcade.claimedChallengeIds, arcade.dailyCounters, visibleDailyChallenges]);

  useEffect(() => {
    if (isGameOffline(spotlightId) && !isAdminUser) {
      const firstValid = visibleSpotlightIds[0];
      if (firstValid && firstValid !== spotlightId) setSpotlightId(firstValid);
    }
  }, [disabledGames, isAdminUser, spotlightId, visibleSpotlightIds]);

  const handleUnlock = (unlockId: string) => {
    const res = unlockArcadeItem(unlockId);
    setArcade(res.state);
    if (res.ok) {
      const item = ARCADE_UNLOCKABLES.find((u) => u.id === unlockId);
      setUnlockFeedback(
        item?.category === 'streak-freeze'
          ? `Added +1 Daily Streak Freeze (${res.state.streakFreezes} in pack).`
          : item
            ? `Unlocked & equipped ${item.name}.`
            : 'Reward unlocked.'
      );
    } else if (res.error) {
      setUnlockFeedback(res.error);
    }
  };

  const handleEquipCosmetic = (
    category: 'chess-victory-fx' | 'chess-montage-style' | 'profile-title',
    targetId: string,
    name: string
  ) => {
    const next = equipArcadeCosmetic(category, targetId);
    setArcade(next);
    setUnlockFeedback(`Equipped ${name}.`);
  };

  const handleRedeemPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoDrop) return;
    const res = redeemPromoCode(promoInput, promoDrop);
    setArcade(res.state);
    setPromoFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setPromoInput('');
    }
  };

  const featuredChessMeta =
    featuredChessVariant && featuredChessVariant !== 'none'
      ? GAME_VARIANTS.find((v) => v.id === featuredChessVariant) ?? null
      : null;
  const featuredDriftTrackMeta = featuredDriftTrackId
    ? DRIFT_TRACKS.find((t) => t.id === featuredDriftTrackId) ?? null
    : null;
  const featuredSkiMapMeta = featuredSkiMapId
    ? SKI_MAPS.find((m) => m.id === featuredSkiMapId) ?? null
    : null;
  const promoAlreadyClaimed =
    Boolean(promoDrop?.active && promoDrop.code && hasRedeemedPromoCode(promoDrop.code));

  return (
    <div className="space-y-12 pb-6">
      {/* Inviting Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-6 sm:p-8 lg:p-10">
        {/* Subtle warm ambient illumination */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-emerald-500/[0.06] dark:bg-emerald-400/[0.07] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-amber-500/[0.05] dark:bg-amber-400/[0.05] blur-3xl"
        />

        <div className="relative space-y-8">
          {/* Quiet Hub Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/70 dark:border-stone-800/70 pb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              <span className="font-medium text-stone-700 dark:text-stone-200">SquareEight Arcade <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">v1.0</span></span>
              <span aria-hidden="true">·</span>
              <span>{totalGamesCount} Games</span>
              <span aria-hidden="true">·</span>
              <span>Offline &amp; Online Ready</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton />

              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                )}
                <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleDarkMode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                {darkMode ? (
                  <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                )}
                <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              {onChangeAccentColor && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccentPickerOpen((open) => !open)}
                    aria-expanded={accentPickerOpen}
                    aria-haspopup="dialog"
                    aria-label="Choose accent color"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span
                      className="inline-block h-3 w-3 rounded-full ring-1 ring-black/15 dark:ring-white/20 shrink-0"
                      style={{
                        backgroundColor:
                          ACCENT_COLOR_PRESETS.find((p) => p.id === accentColor)?.swatchHex ??
                          '#047857',
                      }}
                      aria-hidden="true"
                    />
                    <Palette className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                    <span>{ACCENT_COLOR_PRESETS.find((p) => p.id === accentColor)?.label ?? 'Emerald'}</span>
                  </button>

                  {accentPickerOpen && (
                    <div
                      role="dialog"
                      aria-label="Accent color theme"
                      className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1c1c19] p-3 shadow-xl"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                          Accent Color
                        </span>
                        <button
                          type="button"
                          onClick={() => setAccentPickerOpen(false)}
                          aria-label="Close accent color picker"
                          className="rounded-md p-0.5 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-700 dark:hover:text-stone-200"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Accent color">
                        {ACCENT_COLOR_PRESETS.map((preset) => {
                          const active = accentColor === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                onChangeAccentColor(preset.id);
                                setAccentPickerOpen(false);
                              }}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                <span>Preferences</span>
              </button>

              {onOpenLeaderboards && (
                <button
                  type="button"
                  onClick={onOpenLeaderboards}
                  onMouseEnter={() => onPrefetchGame?.('leaderboards')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Leaderboards</span>
                </button>
              )}
              {onOpenReport && (
                <button
                  type="button"
                  onClick={onOpenReport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Flag className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                  <span>Report</span>
                </button>
              )}

              {(isAdminUser || myStaffBadge) && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    myStaffBadge?.role === 'owner'
                      ? 'border-amber-400/80 dark:border-amber-500/60 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 dark:from-amber-950/75 dark:via-amber-900/50 dark:to-yellow-950/60 text-amber-900 dark:text-amber-200 hover:brightness-95 shadow-xs shadow-amber-500/10'
                      : 'border-emerald-600/40 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60'
                  }`}
                >
                  {myStaffBadge?.role === 'owner' ? (
                    <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                  ) : (
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{myStaffBadge?.roleName || 'Admin'}</span>
                </button>
              )}
            </div>
          </div>

          {myStaffBadge && (
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${getStaffTileClasses(
                myStaffBadge
              )}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${getStaffAvatarClasses(
                    myStaffBadge
                  )}`}
                >
                  {myStaffBadge.role === 'owner' ? (
                    <Crown className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                      {playerNickname}
                    </span>
                    <StaffBadge badge={myStaffBadge} size="sm" />
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5 truncate">
                    Verified SquareEight {myStaffBadge.roleName} · Highlighted across leaderboards, chat &amp; live lobbies
                  </p>
                </div>
              </div>
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-900/15 dark:border-white/15 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-950 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {myStaffBadge.role === 'owner' ? (
                    <Crown className="w-3.5 h-3.5 text-amber-400 dark:text-amber-600" aria-hidden="true" />
                  ) : (
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Open Admin Console</span>
                </button>
              )}
            </div>
          )}

          {onSaveNickname && needsNicknameSetup && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = nicknameDraft.trim();
                if (!cleaned) {
                  setNicknameError('Please enter a nickname.');
                  return;
                }
                setNicknameError(null);
                setNicknameSaving(true);
                void onSaveNickname(cleaned)
                  .then((saved) => {
                    setNicknameDraft('');
                    setNicknameSavedToast(saved);
                  })
                  .finally(() => {
                    setNicknameSaving(false);
                  });
              }}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  Set your player nickname
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Currently using <span className="font-mono font-semibold">{playerNickname}</span>. Saved permanently on this device — change anytime in Preferences.
                </p>
                {nicknameError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-0.5">
                    {nicknameError}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={nicknameDraft}
                  onChange={(e) => {
                    setNicknameDraft(e.target.value);
                    if (nicknameError) setNicknameError(null);
                  }}
                  maxLength={32}
                  placeholder="Enter nickname…"
                  aria-label="Player nickname"
                  className="w-44 sm:w-48 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/50"
                />
                <button
                  type="submit"
                  disabled={nicknameSaving}
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {nicknameSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          )}

          {nicknameSavedToast && !needsNicknameSetup && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
              <span>
                Nickname saved as <span className="font-semibold">{nicknameSavedToast}</span>. You can change it anytime in <span className="font-semibold">Preferences</span>.
              </span>
              <button
                type="button"
                onClick={() => setNicknameSavedToast(null)}
                aria-label="Dismiss saved nickname notice"
                className="text-emerald-700 dark:text-emerald-400 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 2-Column Split Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Copy & Interactive Game Preview Selector */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-7 py-1">
              <div className="space-y-4">
                <h1 className="font-display text-[clamp(2.15rem,4vw,3.35rem)] font-bold tracking-tight leading-[1.08] text-stone-900 dark:text-stone-100 [text-wrap:balance]">
                  Play something memorable tonight.
                </h1>
                <p className="text-base text-stone-600 dark:text-stone-300 leading-relaxed max-w-xl">
                  Handcrafted browser games built for quick parties or deep streaks—battle real-time cards in Crown Clash, dash 3D subway rails, jump pixel worlds, draw &amp; guess live in SketchRush, race GT circuits, or outthink Stockfish.
                </p>
              </div>

              {/* Interactive Spotlight Picker */}
              {hasVisibleGames ? (
                <div className="space-y-4">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-stone-100 dark:bg-stone-900 p-1 border border-stone-200/70 dark:border-stone-800">
                    {visibleSpotlightIds.map((id) => {
                      const active = resolvedSpotlightId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSpotlightId(id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                          }`}
                        >
                          {spotlightGames[id].shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Single Primary Focal CTA + Quiet Secondary Link */}
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <button
                      type="button"
                      disabled={spotlightOffline && !isAdminUser}
                      onClick={activeSpotlight.onLaunch}
                      className={`inline-flex items-center gap-2.5 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-xs transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] whitespace-nowrap shrink-0 ${
                        spotlightOffline && !isAdminUser
                          ? 'bg-stone-500 cursor-not-allowed opacity-75'
                          : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 hover:-translate-y-0.5'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>
                        {spotlightOffline
                          ? isAdminUser
                            ? `${activeSpotlight.ctaLabel} (Admin Preview)`
                            : 'Temporarily Offline'
                          : activeSpotlight.ctaLabel}
                      </span>
                      {(!spotlightOffline || isAdminUser) && (
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>

                    <a
                      href="#arcade-games"
                      className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Browse all {totalGamesCount} games</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200">
                  All games are currently offline for maintenance. Check back soon!
                </div>
              )}

              {/* Clean Unboxed Status Line */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums pt-2 border-t border-stone-200/70 dark:border-stone-800/70">
                {myStaffBadge && <StaffBadge badge={myStaffBadge} size="xs" />}
                <span
                  className="font-bold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1"
                  style={{ color: rankInfo.currentLevel.badgeHex }}
                >
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Lv.{rankInfo.currentLevel.level} {rankInfo.currentLevel.title}
                  </span>
                </span>
                {arcade.equippedTitleId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      &ldquo;{arcade.equippedTitleId}&rdquo;
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-stone-800 dark:text-stone-200">
                  {arcade.xp.toLocaleString()} XP
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{arcade.streakDays}d streak</span>
                </span>
                {xpMultiplier > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {xpMultiplier}x XP Event
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {completedChallengeCount}/{visibleDailyChallenges.length} goals
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {unlockedBadgeCount}/{TIERED_BADGES.length} badges
                </span>
              </div>
            </div>

            {/* Right Interactive Spotlight Card */}
            <div className="lg:col-span-6 flex">
              {hasVisibleGames ? (
                <button
                  type="button"
                  disabled={spotlightOffline && !isAdminUser}
                  onClick={activeSpotlight.onLaunch}
                  className="group relative flex w-full min-h-[300px] sm:min-h-[360px] lg:h-full flex-col justify-end overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900 text-left disabled:cursor-not-allowed"
                >
                  {spotlightOffline && isAdminUser && (
                    <div className="absolute top-4 left-4 z-20 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                      Offline · Admin Preview
                    </div>
                  )}
                  {!imgErrors[activeSpotlight.id] ? (
                    <ProgressiveCoverImage
                      src={activeSpotlight.cover}
                      alt={activeSpotlight.alt}
                      priority
                      onError={() => markImgError(activeSpotlight.id)}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br ${activeSpotlight.fallbackGradient}`}
                    >
                      {activeSpotlight.icon}
                    </div>
                  )}

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-stone-950/92 via-stone-950/45 to-stone-950/10"
                  />

                  <div className="relative z-10 p-6 sm:p-7 space-y-2">
                    <div className="font-mono text-xs text-stone-300 tabular-nums">
                      {activeSpotlight.kicker}
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {activeSpotlight.title}
                    </h2>
                    <p className="text-sm text-stone-200 leading-relaxed max-w-lg">
                      {activeSpotlight.hook}
                    </p>
                    <div className="pt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 group-hover:text-emerald-200 transition-colors">
                      <span>{spotlightOffline && isAdminUser ? 'Open Admin Preview' : 'Launch game'}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex w-full min-h-[300px] sm:min-h-[360px] lg:h-full flex-col items-center justify-center rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900 p-8 text-center text-stone-300 space-y-2">
                  <Gamepad2 className="w-10 h-10 text-amber-400 opacity-85" aria-hidden="true" />
                  <div className="font-display text-xl font-bold text-white">
                    Maintenance in Progress
                  </div>
                  <p className="text-xs text-stone-400 max-w-xs">
                    Games are temporarily offline while updates are being rolled out.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Player Progress Strip */}
      <section aria-label="Player progress summary">
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-stone-200/80 dark:bg-stone-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden">
          {/* Column 1: Rank Level & Spendable XP */}
          <div className="bg-white dark:bg-[#161614] p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                Rank · Lv.{rankInfo.currentLevel.level}
              </span>
              <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {arcade.xp.toLocaleString()} XP
              </span>
            </div>
            <div className="font-display text-lg font-bold text-stone-900 dark:text-stone-100 truncate">
              {rankInfo.currentLevel.title}
            </div>
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${rankInfo.progressPct}%`,
                    backgroundColor: rankInfo.currentLevel.badgeHex,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                <span>{arcade.lifetimeXp.toLocaleString()} lifetime XP</span>
                <span>
                  {rankInfo.nextLevel ? `${rankInfo.xpToNext} to Lv.${rankInfo.nextLevel.level}` : 'Max Rank'}
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Daily Streak & Streak Freezes */}
          <div className="bg-white dark:bg-[#161614] p-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">Daily Streak</span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{arcade.streakFreezes} freeze{arcade.streakFreezes === 1 ? '' : 's'}</span>
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <Flame className="w-5 h-5 text-amber-500 shrink-0 self-center" aria-hidden="true" />
              <span className="font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                {arcade.streakDays} {arcade.streakDays === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              Best {arcade.bestStreakDays}d · {completedChallengeCount}/{visibleDailyChallenges.length} daily goals
            </div>
          </div>

          {/* Column 3: Chess & Tactics Elo */}
          <div className="bg-white dark:bg-[#161614] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">Chess Rating</span>
              <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                Tactics {summary.puzzleTacticalRating}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
              {summary.chessElo.rating}
            </div>
            <div className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              Peak {summary.chessElo.peakRating} · {summary.puzzlesSolved + summary.endgamesDone} drills
            </div>
          </div>

          {/* Column 4: Badges & Locker Showcase */}
          <div className="bg-white dark:bg-[#161614] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-500 dark:text-stone-400">Tiered Badges</span>
                <button
                  type="button"
                  onClick={() => setBadgesModalOpen(true)}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  View all {TIERED_BADGES.length}
                </button>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <Award className="w-5 h-5 text-amber-500 shrink-0 self-center" aria-hidden="true" />
                <span className="font-mono text-2xl font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  {unlockedBadgeCount}/{TIERED_BADGES.length}
                </span>
              </div>
            </div>
            <div className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
              {arcade.unlockedIds.length}/{ARCADE_UNLOCKABLES.length} locker items
              {!isGameHidden('pool') && ` · ${arcade.poolStats.wins} pool wins`}
            </div>
          </div>
        </div>
      </section>

      {/* Games Showcase Grid */}
      <section id="arcade-games" className="space-y-6 scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100 [text-wrap:balance]">
              {totalGamesCount === 0
                ? 'No Games Currently Online'
                : totalGamesCount === 1
                  ? '1 Online World'
                  : `All ${totalGamesCount} Worlds`}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
              Jump straight into a match, practice solo lines, or battle calibrated AI bots.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {visibleSpotlightIds.length === 0 && (
            <div className="md:col-span-2 rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] p-8 text-center text-sm text-stone-600 dark:text-stone-400">
              All games are temporarily offline for maintenance.
            </div>
          )}
          {/* Card 1: SquareEight Chess */}
          {!isGameHidden('chess') && (
          <article className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5">
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('chess') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.chess ? (
                <ProgressiveCoverImage
                  src={chessHubCover}
                  alt="Tournament wooden and emerald chessboard mid-game"
                  priority
                  onError={() => markImgError('chess')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-950 via-stone-900 to-stone-950 text-emerald-300">
                  <Swords className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-stone-950/50 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>{summary.chessElo.rating} Elo</span>
                  <span aria-hidden="true">·</span>
                  <span>10 Stockfish Levels</span>
                  <span aria-hidden="true">·</span>
                  <span>17 Variants</span>
                </div>
                <h3 className="font-display text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  SquareEight Chess
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Full FIDE chess studio with Bomb Chess explosions, Crazyhouse, King of the Hill, 3-Check, Fog of War, 24 personalities, Puzzle Rush, and Stockfish review.
                </p>
                {featuredChessMeta && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Event Spotlight Rule: {featuredChessMeta.label}
                  </p>
                )}
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onSelectChess('puzzles')}
                    className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                  >
                    Tactics &amp; Puzzle Rush
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectChess('endgames')}
                    className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                  >
                    Endgame Drills
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectChess('archive')}
                    className="text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                  >
                    Match Archive ({summary.matchesCount})
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('chess') && !isAdminUser}
                  onClick={() => onSelectChess('play')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-3 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('chess')
                      ? isAdminUser
                        ? 'Play Chess (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Chess'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 2: Apex GT Racing 3D */}
          {!isGameHidden('drift') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('drift')}
            onFocus={() => onPrefetchGame?.('drift')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('drift') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.drift ? (
                <ProgressiveCoverImage
                  src={driftHubCover}
                  alt="Emerald GT3 supercar racing through a sunset coastal circuit with smart rivals"
                  priority
                  onError={() => markImgError('drift')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-950 via-stone-900 to-stone-950 text-emerald-300">
                  <Gauge className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-stone-950/50 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3D GT Racing</span>
                  <span aria-hidden="true">·</span>
                  <span>{DRIFT_TRACKS.length} Circuits</span>
                  <span aria-hidden="true">·</span>
                  <span>Online P2P 1v1</span>
                </div>
                <h3 className="font-display text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Apex GT Racing 3D
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  High-speed 3-lap GT racing across 8 realistic circuits with slipstream drafting, nitro boost pads, 1st-person cockpit view, ghost replays, and live online 1v1 lobbies.
                </p>
                {featuredDriftTrackMeta && (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Event Spotlight Circuit: {featuredDriftTrackMeta.name}
                  </p>
                )}
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Best Score:{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.bestDriftScore > 0 ? summary.bestDriftScore.toLocaleString() : '—'}
                    </strong>
                  </span>
                  <span>{summary.totalDriftRuns} races completed</span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('drift') && !isAdminUser}
                  onClick={onSelectDrift}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-3 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('drift')
                      ? isAdminUser
                        ? 'Race Apex GT 3D (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Race Apex GT 3D'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 3: Cork7 Alpine Ski */}
          {!isGameHidden('ski') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('ski')}
            onFocus={() => onPrefetchGame?.('ski')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('ski') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.ski ? (
                <ProgressiveCoverImage
                  src={skiHubCover}
                  alt="Freestyle skier performing an airborne cork grab over a sunlit alpine park"
                  onError={() => markImgError('ski')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-sky-900 via-slate-900 to-stone-950 text-sky-300">
                  <Mountain className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3D Freestyle</span>
                  <span aria-hidden="true">·</span>
                  <span>{SKI_MAPS.length} Runs</span>
                  <span aria-hidden="true">·</span>
                  <span>Ghost + Endless</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Cork7 Alpine Ski
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Carve alpine parks or survive procedural backcountry chutes with Cork 720 grabs and rail combos.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                  {SKI_MAPS.map((m) => {
                    const isFeaturedMap = featuredSkiMapMeta?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectSki(m.id)}
                        title={`Drop into ${m.name} (${m.difficulty})`}
                        className={`font-medium transition-colors whitespace-nowrap ${
                          isFeaturedMap
                            ? 'text-amber-700 dark:text-amber-400 font-semibold underline decoration-amber-500/60 underline-offset-4'
                            : 'text-stone-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-400'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('ski') && !isAdminUser}
                  onClick={() => onSelectSki()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('ski')
                      ? isAdminUser
                        ? 'Open Ski Lodge (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Open Ski Lodge'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 4: Pool 2.0 Billiards */}
          {!isGameHidden('pool') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('pool')}
            onFocus={() => onPrefetchGame?.('pool')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('pool') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.pool ? (
                <ProgressiveCoverImage
                  src={poolHubCover}
                  alt="Overhead emerald felt 8-Ball billiard table with racked balls and wooden cue"
                  onError={() => markImgError('pool')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-900 via-stone-900 to-stone-950 text-emerald-300">
                  <CircleDot className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>8-Ball &amp; 9-Ball</span>
                  <span aria-hidden="true">·</span>
                  <span>Trick Shots</span>
                  <span aria-hidden="true">·</span>
                  <span>Online</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Pool 2.0 Billiards
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  8-Ball, 9-Ball diamond, 5 Trick Shot challenges, interactive Topspin/Backspin English, and live online tables.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Won{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {arcade.poolStats.wins}/{arcade.poolStats.gamesPlayed}
                    </strong>
                  </span>
                  <span>{arcade.poolStats.ballsPotted} balls potted</span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('pool') && !isAdminUser}
                  onClick={onSelectPool}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('pool')
                      ? isAdminUser
                        ? 'Play Pool 2.0 (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Pool 2.0'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 5: Metro Heist 3D */}
          {!isGameHidden('heist') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('heist')}
            onFocus={() => onPrefetchGame?.('heist')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('heist') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.heist ? (
                <ProgressiveCoverImage
                  src={heistHubCover}
                  alt="Crimson getaway muscle car escaping police cruisers past a neon city bank"
                  onError={() => markImgError('heist')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-950 via-stone-900 to-stone-950 text-rose-300">
                  <Crosshair className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3D Action</span>
                  <span aria-hidden="true">·</span>
                  <span>4 Weapons</span>
                  <span aria-hidden="true">·</span>
                  <span>5-Star Chase</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Metro Heist 3D
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Smash-and-grab bank robberies, getaway muscle cars, 4 weapons, and relentless 5-star police pursuits.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Best{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.heist.bestScore > 0 ? summary.heist.bestScore.toLocaleString() : '—'}
                    </strong>
                  </span>
                  <span>
                    {summary.heist.bestCash > 0
                      ? `$${summary.heist.bestCash.toLocaleString()} haul`
                      : `${summary.heist.runsPlayed} runs`}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('heist') && !isAdminUser}
                  onClick={onSelectHeist}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('heist')
                      ? isAdminUser
                        ? 'Play Metro Heist (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Metro Heist'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 6: Skybound Brawl */}
          {!isGameHidden('brawl') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('brawl')}
            onFocus={() => onPrefetchGame?.('brawl')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('brawl') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.brawl ? (
                <ProgressiveCoverImage
                  src={brawlHubCover}
                  alt="Armored blade warrior clashing with a lightning striker over floating sky temple platforms"
                  onError={() => markImgError('brawl')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-950 via-amber-950 to-stone-950 text-amber-300">
                  <Zap className="w-12 h-12 opacity-70" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>2D Platform Fighter</span>
                  <span aria-hidden="true">·</span>
                  <span>8 Fighters</span>
                  <span aria-hidden="true">·</span>
                  <span>vs Bots</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Skybound Brawl
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Smash-style pixel combat across 7 stages with Ultimates, Stage Items, Hazards, Arcade Boss Rush, King of the Hill, and Training Lab.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Won{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.brawl.wins}/{summary.brawl.matchesPlayed}
                    </strong>
                  </span>
                  <span>{summary.brawl.totalKos} career KOs</span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('brawl') && !isAdminUser}
                  onClick={onSelectBrawl}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('brawl')
                      ? isAdminUser
                        ? 'Play Skybound Brawl (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Skybound Brawl'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 7: Striker Shootout 3D */}
          {!isGameHidden('striker') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('striker')}
            onFocus={() => onPrefetchGame?.('striker')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-gradient-to-br from-emerald-950 via-teal-950 to-stone-950 overflow-hidden flex items-center justify-center">
              {isAdminUser && isGameOffline('striker') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <svg
                viewBox="0 0 400 225"
                className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="pitchG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#064e3b" />
                    <stop offset="100%" stopColor="#022c22" />
                  </linearGradient>
                </defs>
                <rect width="400" height="225" fill="url(#pitchG)" />
                <path d="M90 115 L90 48 L310 48 L310 115" fill="none" stroke="#f8fafc" strokeWidth="5" strokeLinecap="round" />
                <path d="M95 52 L305 52 L292 108 L108 108 Z" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
                <line x1="20" y1="115" x2="380" y2="115" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
                <path d="M120 115 L100 175 L300 175 L280 115" fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth="2" />
                <circle cx="288" cy="64" r="14" fill="rgba(245,158,11,0.22)" stroke="#f59e0b" strokeWidth="2.5" />
                <path d="M200 194 Q 290 142 288 64" fill="none" stroke="#34d399" strokeWidth="3.5" strokeDasharray="6 6" />
                <circle cx="200" cy="194" r="11" fill="#f8fafc" stroke="#18181b" strokeWidth="2.5" />
              </svg>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/50 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3D Flick-to-Curve</span>
                  <span aria-hidden="true">·</span>
                  <span>Penalty Duel</span>
                  <span aria-hidden="true">·</span>
                  <span>Pass &amp; Play 2P</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Striker Shootout 3D
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Swipe to whip Magnus curlers around defender walls into top-bins target rings, dive in goal during 5-round shootouts, or play Pass &amp; Play.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Duel Wins{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.striker.duelWins}
                    </strong>
                  </span>
                  <span>{summary.striker.goalsScored} goals · {summary.striker.topBinsScored} top bins</span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('striker') && !isAdminUser}
                  onClick={onSelectStriker}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('striker')
                      ? isAdminUser
                        ? 'Play Striker 3D (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Striker 3D'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 8: Pitch Official: Referee Sim */}
          {!isGameHidden('referee') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('referee')}
            onFocus={() => onPrefetchGame?.('referee')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-gradient-to-br from-stone-900 via-emerald-950 to-stone-950 overflow-hidden flex items-center justify-center">
              {isAdminUser && isGameOffline('referee') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <svg
                viewBox="0 0 400 225"
                className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="refPitchG" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#14532d" />
                    <stop offset="100%" stopColor="#052e16" />
                  </linearGradient>
                </defs>
                <rect width="400" height="225" fill="url(#refPitchG)" />
                <rect x="28" y="22" width="344" height="181" fill="none" stroke="rgba(248,250,252,0.5)" strokeWidth="2" />
                <line x1="200" y1="22" x2="200" y2="203" stroke="rgba(248,250,252,0.4)" strokeWidth="2" />
                <circle cx="200" cy="112" r="34" fill="none" stroke="rgba(248,250,252,0.4)" strokeWidth="2" />
                <rect x="292" y="54" width="80" height="117" fill="none" stroke="rgba(248,250,252,0.45)" strokeWidth="2" />
                {/* VAR Offside Calibration Lines */}
                <line x1="274" y1="18" x2="274" y2="207" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="6 4" />
                <line x1="286" y1="18" x2="286" y2="207" stroke="#ef4444" strokeWidth="2.5" />
                {/* Players + Ref */}
                <circle cx="274" cy="108" r="9" fill="#0284c7" stroke="#f8fafc" strokeWidth="2" />
                <circle cx="286" cy="96" r="9" fill="#dc2626" stroke="#facc15" strokeWidth="2.5" />
                <circle cx="212" cy="134" r="10" fill="#facc15" stroke="#09090b" strokeWidth="2.2" />
                {/* Pocket Cards */}
                <rect x="44" y="138" width="22" height="32" rx="3" fill="#facc15" stroke="#09090b" strokeWidth="2" transform="rotate(-10 55 154)" />
                <rect x="64" y="142" width="22" height="32" rx="3" fill="#e11d48" stroke="#09090b" strokeWidth="2" transform="rotate(8 75 158)" />
                {/* VAR Overlay Tag */}
                <rect x="42" y="34" width="110" height="24" rx="5" fill="rgba(9,9,11,0.85)" stroke="#f59e0b" strokeWidth="1.5" />
                <text x="97" y="50" textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="bold" fontFamily="monospace">
                  VAR CHECK +12cm
                </text>
              </svg>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/50 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3D Match Sim</span>
                  <span aria-hidden="true">·</span>
                  <span>3D VAR Lasers</span>
                  <span aria-hidden="true">·</span>
                  <span>4 Formats</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Pitch Official: Referee Sim 3D
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Patrol a full 3D stadium, blow for tackles &amp; box dives, signal advantage, raise yellow or red cards, orbit 3D VAR replays, and earn S+ grades.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Best Acc{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.referee.bestAccuracyPct}%
                    </strong>
                  </span>
                  <span>
                    {summary.referee.matchesOfficiated} matches · {summary.referee.varOverturns} VAR calls
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('referee') && !isAdminUser}
                  onClick={onSelectReferee}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('referee')
                      ? isAdminUser
                        ? 'Play Referee Sim (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Referee Sim'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 9: SketchRush Online */}
          {!isGameHidden('sketch') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('sketch')}
            onFocus={() => onPrefetchGame?.('sketch')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('sketch') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.sketch ? (
                <ProgressiveCoverImage
                  src={sketchHubCover}
                  alt="Sunlit digital artist studio desk with colorful marker brushstrokes and sketchbook"
                  onError={() => markImgError('sketch')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-950 via-stone-900 to-emerald-950 text-amber-300">
                  <Palette className="w-12 h-12 opacity-75" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>Online Draw &amp; Guess</span>
                  <span aria-hidden="true">·</span>
                  <span>2–8 Players</span>
                  <span aria-hidden="true">·</span>
                  <span>Solo Studio</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  SketchRush Online
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Draw secret prompts with brush, fill bucket, and shape tools while online friends race to guess in live chat, or sketch solo for practice.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Guessed{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.sketch.wordsGuessed}
                    </strong>
                  </span>
                  <span>
                    {summary.sketch.wins} party wins · {summary.sketch.bestScore.toLocaleString()} best pts
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('sketch') && !isAdminUser}
                  onClick={onSelectSketch}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('sketch')
                      ? isAdminUser
                        ? 'Play SketchRush (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play SketchRush'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 10: Hookshot Courier */}
          {!isGameHidden('hookshot') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('hookshot')}
            onFocus={() => onPrefetchGame?.('hookshot')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('hookshot') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.hookshot ? (
                <ProgressiveCoverImage
                  src={hookshotHubCover}
                  alt="Rooftop courier swinging on a brass grapple cable across sunlit terracotta rooftops"
                  onError={() => markImgError('hookshot')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-950 via-emerald-950 to-stone-950 text-amber-300">
                  <Anchor className="w-12 h-12 opacity-75" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>10 Districts</span>
                  <span aria-hidden="true">·</span>
                  <span>4 Speedrun Trials</span>
                  <span aria-hidden="true">·</span>
                  <span>Level Editor</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Hookshot Courier
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Swing between brass rooftop anchors, bounce off cafe awnings, ride chimney updrafts, and chase Platinum & Diamond medals against your own ghost.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Delivered{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.hookshot.deliveriesCompleted}
                    </strong>
                  </span>
                  <span>
                    {summary.hookshot.bestSpeedKmh > 0
                      ? `Top ${summary.hookshot.bestSpeedKmh} km/h · ${summary.hookshot.totalParcels} mail`
                      : 'Bronze to Diamond medals'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('hookshot') && !isAdminUser}
                  onClick={onSelectHookshot}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('hookshot')
                      ? isAdminUser
                        ? 'Play Hookshot Courier (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Hookshot Courier'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 11: Autobahn Sim */}
          {!isGameHidden('autobahn') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('autobahn')}
            onFocus={() => onPrefetchGame?.('autobahn')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-stone-900 overflow-hidden">
              {isAdminUser && isGameOffline('autobahn') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.autobahn ? (
                <ProgressiveCoverImage
                  src={autobahnHubCover}
                  alt="First-person cockpit driving down Germany's A8 Autobahn with Polizei cruiser and Bavarian Alps"
                  onError={() => markImgError('autobahn')}
                  className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-amber-950 text-amber-300">
                  <CarFront className="w-12 h-12 opacity-75" aria-hidden="true" />
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/45 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>First-Person Sim</span>
                  <span aria-hidden="true">·</span>
                  <span>Auto &amp; Manual</span>
                  <span aria-hidden="true">·</span>
                  <span>German Radio</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Autobahn Sim
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Cruise Germany&apos;s A8 past forests, Fachwerkstadt, and Alpine viaducts. Yield for Polizei &amp; ambulances, beat side quests, and buy up to a 405 km/h V10.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Cash{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      €{Math.round(summary.autobahn.cashEur).toLocaleString()}
                    </strong>
                  </span>
                  <span>
                    {summary.autobahn.bestSpeedKmh > 0
                      ? `Best ${summary.autobahn.bestSpeedKmh} km/h · ${summary.autobahn.ownedCars.length}/5 cars`
                      : `${summary.autobahn.ownedCars.length}/5 cars unlocked`}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('autobahn') && !isAdminUser}
                  onClick={onSelectAutobahn}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-700 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('autobahn')
                      ? isAdminUser
                        ? 'Drive Autobahn Sim (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Drive Autobahn Sim'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 12: Bat Cave */}
          {!isGameHidden('batcave') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('batcave')}
            onFocus={() => onPrefetchGame?.('batcave')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#070A12] overflow-hidden">
              {isAdminUser && isGameOffline('batcave') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#070A12] via-[#161936] to-[#0B0F1A] relative">
                <svg
                  viewBox="0 0 320 180"
                  className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="sq8-bat-glow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#A855F7" stopOpacity="0.48" />
                      <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  {/* Stalactites & Stalagmites */}
                  <polygon points="36,0 76,0 60,54 56,82 48,48" fill="#1E2538" />
                  <line x1="56" y1="82" x2="56" y2="52" stroke="#38BDF8" strokeWidth="2" />
                  <polygon points="224,0 268,0 250,48 246,74 238,44" fill="#1E2538" />
                  <line x1="246" y1="74" x2="246" y2="48" stroke="#A855F7" strokeWidth="2" />
                  <polygon points="150,180 198,180 182,126 174,104 164,132" fill="#1E2538" />
                  <line x1="174" y1="104" x2="174" y2="132" stroke="#F59E0B" strokeWidth="2" />
                  {/* Amber echo orbs */}
                  <polygon points="246,112 254,122 246,132 238,122" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.5" />
                  <polygon points="56,120 62,128 56,136 50,128" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.2" opacity="0.85" />
                  {/* Purple flight trail */}
                  <path d="M 38 96 Q 80 108 118 86" fill="none" stroke="#A855F7" strokeWidth="3.5" strokeLinecap="round" opacity="0.55" />
                  {/* Bat aura & silhouette */}
                  <circle cx="128" cy="84" r="36" fill="url(#sq8-bat-glow)" />
                  <g transform="translate(128 84) rotate(-8)">
                    <path d="M-2,-3 Q-18,-22 -30,-6 Q-18,4 -4,4 Z" fill="#4C1D95" />
                    <ellipse cx="0" cy="0" rx="15" ry="11" fill="#6D28D9" />
                    <polygon points="2,-9 7,-21 11,-7" fill="#7C3AED" />
                    <polygon points="-4,-9 -1,-19 3,-9" fill="#7C3AED" />
                    <path d="M-1,1 Q-16,-20 -28,2 L-16,8 L-8,6 Z" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1.2" />
                    <circle cx="8" cy="-2" r="2.7" fill="#FBBF24" />
                    <circle cx="9" cy="-2" r="1.1" fill="#0F172A" />
                    <polygon points="10,4 12,8 14,4" fill="#FFFFFF" />
                  </g>
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/55 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>One-Touch Arcade</span>
                  <span aria-hidden="true">·</span>
                  <span>Crystal Orbs</span>
                  <span aria-hidden="true">·</span>
                  <span>Speed Scaling</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Bat Cave
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Tippe oder halte zum Hochfliegen, lass los zum Sinken. Weiche Stalaktiten und beweglichen Toren aus — mit jedem Punkt steigt dein Tempo!
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.batcave.bestScore}
                    </strong>
                  </span>
                  <span>
                    {summary.batcave.runsPlayed > 0
                      ? `Top ${summary.batcave.bestSpeedMultiplier.toFixed(1)}x · ${summary.batcave.runsPlayed} Flüge`
                      : 'Noch kein Flug'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('batcave') && !isAdminUser}
                  onClick={onSelectBatCave}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-purple-700 dark:hover:bg-purple-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('batcave')
                      ? isAdminUser
                        ? 'Play Bat Cave (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Bat Cave'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 13: Block Blast */}
          {!isGameHidden('blockblast') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('blockblast')}
            onFocus={() => onPrefetchGame?.('blockblast')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#0B111C] overflow-hidden">
              {isAdminUser && isGameOffline('blockblast') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0B111C] via-[#131D2E] to-[#1A1629] relative">
                <svg
                  viewBox="0 0 320 180"
                  className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  aria-hidden="true"
                >
                  {/* Board outer frame */}
                  <rect x="40" y="18" width="144" height="144" rx="10" fill="#141B29" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
                  {/* 8x8 Subtle background grid cells */}
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((r) =>
                    [0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
                      <rect
                        key={`${r}-${c}`}
                        x={48 + c * 16}
                        y={26 + r * 16}
                        width={14}
                        height={14}
                        rx="2.5"
                        fill={(r + c) % 2 === 0 ? '#182234' : '#151E2E'}
                      />
                    ))
                  )}
                  {/* Highlighted clear-ready row 5 */}
                  <rect x="47" y="105" width="130" height="16" rx="3" fill="rgba(250,204,21,0.2)" stroke="rgba(250,204,21,0.75)" strokeWidth="1.2" />
                  {/* Colored gem blocks */}
                  {[
                    [0, 0, '#0EA5E9'], [0, 1, '#0EA5E9'], [1, 0, '#0EA5E9'],
                    [0, 4, '#A855F7'], [0, 5, '#A855F7'], [1, 4, '#A855F7'], [1, 5, '#A855F7'],
                    [2, 2, '#10B981'], [3, 2, '#10B981'], [3, 3, '#10B981'],
                    [5, 0, '#F97316'], [5, 1, '#F97316'], [5, 2, '#F59E0B'], [5, 3, '#F59E0B'],
                    [5, 5, '#EC4899'], [5, 6, '#EC4899'], [5, 7, '#EC4899'],
                    [6, 1, '#10B981'], [7, 1, '#10B981'], [7, 2, '#10B981'],
                    [6, 5, '#0EA5E9'], [6, 6, '#0EA5E9'],
                    [4, 6, '#F59E0B'], [4, 7, '#F59E0B'],
                  ].map(([r, c, col], i) => (
                    <g key={i}>
                      <rect x={48 + (c as number) * 16} y={26 + (r as number) * 16} width={14} height={14} rx="2.5" fill={col as string} />
                      <rect x={50 + (c as number) * 16} y={28 + (r as number) * 16} width={10} height={4} rx="1" fill="#FFFFFF" opacity="0.32" />
                    </g>
                  ))}
                  {/* Ghost block completing row 5 */}
                  <rect x={112} y={106} width={14} height={14} rx="2.5" fill="#F97316" opacity="0.55" stroke="#FDBA74" strokeWidth="1" />
                  {/* Right tray slots */}
                  <rect x="206" y="22" width="76" height="40" rx="7" fill="#141B29" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
                  <rect x="220" y="34" width="14" height="14" rx="2.5" fill="#F97316" />
                  <rect x="236" y="34" width="14" height="14" rx="2.5" fill="#F97316" />
                  <rect x="252" y="34" width="14" height="14" rx="2.5" fill="#F97316" />

                  <rect x="206" y="70" width="76" height="40" rx="7" fill="#1E293B" stroke="#F97316" strokeWidth="1.6" />
                  <rect x="228" y="77" width="12" height="12" rx="2" fill="#A855F7" />
                  <rect x="242" y="77" width="12" height="12" rx="2" fill="#A855F7" />
                  <rect x="228" y="91" width="12" height="12" rx="2" fill="#A855F7" />
                  <rect x="242" y="91" width="12" height="12" rx="2" fill="#A855F7" />

                  <rect x="206" y="118" width="76" height="40" rx="7" fill="#141B29" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
                  <rect x="229" y="125" width="12" height="12" rx="2" fill="#10B981" />
                  <rect x="229" y="139" width="12" height="12" rx="2" fill="#10B981" />
                  <rect x="243" y="139" width="12" height="12" rx="2" fill="#10B981" />
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/55 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>8×8 Puzzle</span>
                  <span aria-hidden="true">·</span>
                  <span>Drag &amp; Tap</span>
                  <span aria-hidden="true">·</span>
                  <span>Combo Multiplier</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Block Blast
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Platziere bunte Block-Formen auf dem 8×8-Feld, bilde volle Reihen &amp; Spalten und kassiere All-Clear- sowie Combo-Boni!
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.blockblast.bestScore}
                    </strong>
                  </span>
                  <span>
                    {summary.blockblast.runsPlayed > 0
                      ? `Combo x${summary.blockblast.bestCombo} · ${summary.blockblast.totalLinesCleared} Linien`
                      : 'Noch keine Runde'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('blockblast') && !isAdminUser}
                  onClick={onSelectBlockBlast}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('blockblast')
                      ? isAdminUser
                        ? 'Play Block Blast (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Block Blast'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 14: Brick Blitz */}
          {!isGameHidden('brickblitz') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('brickblitz')}
            onFocus={() => onPrefetchGame?.('brickblitz')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#070B14] overflow-hidden">
              {isAdminUser && isGameOffline('brickblitz') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#070B14] via-[#0B1220] to-[#0F172A] relative">
                <svg
                  viewBox="0 0 320 180"
                  className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  aria-hidden="true"
                >
                  {/* Side glow walls */}
                  <rect x="8" y="8" width="304" height="164" fill="none" stroke="#38BDF8" strokeWidth="1.5" opacity="0.5" />
                  {/* Layered brick rows */}
                  {[
                    ['#FACC15', '#F97316', '#F97316', '#F97316', '#06B6D4', '#06B6D4', '#F97316', '#FACC15'],
                    ['#F59E0B', '#F59E0B', '#475569', '#F59E0B', '#F59E0B', '#475569', '#F59E0B', '#F59E0B'],
                    ['#38BDF8', '#38BDF8', '#38BDF8', null, null, '#38BDF8', '#38BDF8', '#38BDF8'],
                    ['#10B981', '#A855F7', null, null, null, null, '#A855F7', '#10B981'],
                  ].map((row, r) =>
                    row.map((col, c) =>
                      col ? (
                        <g key={`${r}-${c}`}>
                          <rect
                            x={22 + c * 35}
                            y={20 + r * 18}
                            width={31}
                            height={13}
                            rx="3"
                            fill={col}
                          />
                          <rect
                            x={24 + c * 35}
                            y={22 + r * 18}
                            width={27}
                            height={4}
                            rx="1.5"
                            fill="#FFFFFF"
                            opacity="0.3"
                          />
                        </g>
                      ) : null
                    )
                  )}
                  {/* Falling power-up pill */}
                  <rect x="144" y="96" width="32" height="11" rx="5.5" fill="#E11D48" stroke="#FFF1F2" strokeWidth="1" />
                  <text x="160" y="104" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontFamily="monospace" fontWeight="bold">LASER</text>
                  {/* Ball trail & glowing ball */}
                  <circle cx="198" cy="126" r="4" fill="#F97316" opacity="0.25" />
                  <circle cx="206" cy="116" r="5" fill="#F97316" opacity="0.45" />
                  <circle cx="215" cy="105" r="6" fill="#F97316" stroke="#FEF08A" strokeWidth="1.5" />
                  {/* Laser bolts */}
                  <rect x="122" y="118" width="2.5" height="14" rx="1" fill="#FB7185" />
                  <rect x="195" y="128" width="2.5" height="14" rx="1" fill="#FB7185" />
                  {/* Paddle */}
                  <rect x="112" y="148" width="96" height="11" rx="5.5" fill="#F8FAFC" stroke="#38BDF8" strokeWidth="1.2" />
                  <rect x="144" y="151" width="32" height="5" rx="2.5" fill="#F97316" />
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/55 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>12 Level</span>
                  <span aria-hidden="true">·</span>
                  <span>8 Power-Ups</span>
                  <span aria-hidden="true">·</span>
                  <span>Kampagne &amp; Endlos</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Brick Blitz
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Knacke Stahl-, Gold- und Power-Up-Steine mit Feuerball, 3x Multiball, Laser-Kanone, Magnet und Energieschild!
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.brickblitz.bestScore}
                    </strong>
                  </span>
                  <span>
                    {summary.brickblitz.runsPlayed > 0
                      ? `Lvl ${summary.brickblitz.maxUnlockedLevel}/12 · ${summary.brickblitz.totalBricksBroken} Steine`
                      : 'Level 1 bereit'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('brickblitz') && !isAdminUser}
                  onClick={onSelectBrickBlitz}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-sky-600 dark:hover:bg-sky-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('brickblitz')
                      ? isAdminUser
                        ? 'Play Brick Blitz (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Brick Blitz'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 15: Dino Runner */}
          {!isGameHidden('dinorunner') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('dinorunner')}
            onFocus={() => onPrefetchGame?.('dinorunner')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#0F172A] overflow-hidden">
              {isAdminUser && isGameOffline('dinorunner') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#0B1021] via-[#131F36] to-[#1E293B] relative">
                <svg
                  viewBox="0 0 320 180"
                  className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  aria-hidden="true"
                >
                  {/* Crescent moon & stars */}
                  <circle cx="256" cy="40" r="14" fill="#FEF3C7" />
                  <circle cx="262" cy="36" r="12" fill="#0E172A" />
                  <rect x="44" y="28" width="3" height="3" fill="#F8FAFC" opacity="0.85" />
                  <rect x="116" y="22" width="2" height="2" fill="#F8FAFC" opacity="0.7" />
                  <rect x="182" y="42" width="3" height="3" fill="#F8FAFC" opacity="0.8" />
                  <rect x="290" y="66" width="2" height="2" fill="#F8FAFC" opacity="0.6" />
                  {/* Distant cloud */}
                  <rect x="128" y="64" width="44" height="8" fill="#334155" />
                  <rect x="136" y="58" width="24" height="6" fill="#334155" />
                  {/* Ground line & bumps */}
                  <rect x="0" y="140" width="320" height="2" fill="#94A3B8" />
                  <rect x="24" y="149" width="12" height="2" fill="#475569" />
                  <rect x="108" y="152" width="8" height="2" fill="#475569" />
                  <rect x="218" y="148" width="16" height="2" fill="#475569" />
                  <rect x="284" y="154" width="10" height="2" fill="#475569" />
                  {/* Stylized Pixel T-Rex */}
                  <g fill="#F1F5F9" transform="translate(56 84)">
                    <rect x="26" y="0" width="24" height="16" />
                    <rect x="32" y="4" width="4" height="4" fill="#0F172A" />
                    <rect x="26" y="16" width="18" height="6" />
                    <rect x="14" y="22" width="28" height="20" />
                    <rect x="4" y="26" width="10" height="12" />
                    <rect x="0" y="22" width="6" height="8" />
                    <rect x="18" y="42" width="6" height="14" />
                    <rect x="32" y="42" width="6" height="10" />
                    <rect x="38" y="26" width="8" height="4" />
                  </g>
                  {/* Pixel Cactus cluster */}
                  <g fill="#6EE7B7">
                    <rect x="198" y="102" width="10" height="38" />
                    <rect x="190" y="114" width="8" height="5" />
                    <rect x="190" y="104" width="5" height="14" />
                    <rect x="208" y="118" width="8" height="5" />
                    <rect x="211" y="106" width="5" height="17" />
                    <rect x="228" y="112" width="8" height="28" />
                    <rect x="222" y="122" width="6" height="4" />
                    <rect x="222" y="115" width="4" height="10" />
                  </g>
                  {/* Flying Balloon silhouette (Flieger skin hint) */}
                  <rect x="264" y="76" width="16" height="12" rx="2" fill="#EF4444" />
                  <rect x="269" y="76" width="5" height="12" fill="#FEF3C7" />
                  <rect x="268" y="92" width="8" height="4" fill="#92400E" />
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/55 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>3 Skins</span>
                  <span aria-hidden="true">·</span>
                  <span>Tag &amp; Nacht</span>
                  <span aria-hidden="true">·</span>
                  <span>Explosion FX</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Dino Runner
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Wähle zwischen T-Rex, Flieger oder Rakete, weiche Kakteen, Türmen, Kristallen und Asteroiden aus und knacke deinen HI-Score!
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.dinorunner.bestScore}
                    </strong>
                  </span>
                  <span>
                    {summary.dinorunner.runsPlayed > 0
                      ? `${summary.dinorunner.runsPlayed} Läufe · Skin ${
                          summary.dinorunner.selectedSkin === 'plane'
                            ? 'Flieger'
                            : summary.dinorunner.selectedSkin === 'rocket'
                            ? 'Rakete'
                            : 'T-Rex'
                        }`
                      : 'Noch kein Lauf'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('dinorunner') && !isAdminUser}
                  onClick={onSelectDinoRunner}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-600 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('dinorunner')
                      ? isAdminUser
                        ? 'Play Dino Runner (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Dino Runner'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 16: Grand Salon Casino */}
          {!isGameHidden('casino') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('casino')}
            onFocus={() => onPrefetchGame?.('casino')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#0b0d0f] overflow-hidden">
              {isAdminUser && isGameOffline('casino') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b0d0f] via-[#0f422e] to-[#1e1810] relative">
                <svg
                  viewBox="0 0 320 180"
                  className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                  aria-hidden="true"
                >
                  {/* Subtle felt arc */}
                  <ellipse cx="160" cy="185" rx="190" ry="125" fill="#0f422e" opacity="0.65" />
                  <ellipse cx="160" cy="185" rx="170" ry="108" fill="none" stroke="#cfa842" strokeOpacity="0.28" strokeWidth="1.5" />
                  {/* Roulette wheel on left */}
                  <g transform="translate(88 94)">
                    <circle r="52" fill="#2b170e" stroke="#cfa842" strokeWidth="2.5" />
                    <circle r="40" fill="#15181c" stroke="#cfa842" strokeWidth="1.2" />
                    <circle r="28" fill="#0f6843" stroke="#e6c66a" strokeWidth="1.2" />
                    <path d="M-28 0 H28 M0 -28 V28" stroke="#e6c66a" strokeWidth="2.2" opacity="0.85" />
                    <circle r="9" fill="#cfa842" />
                    <circle cx="24" cy="-22" r="4.5" fill="#faf7f0" />
                    <path d="M0 -40 A40 40 0 0 1 28 -28 L20 -20 A28 28 0 0 0 0 -28 Z" fill="#a31c24" />
                    <path d="M28 28 A40 40 0 0 1 0 40 L0 28 A28 28 0 0 0 20 20 Z" fill="#a31c24" />
                    <path d="M-40 0 A40 40 0 0 1 -28 -28 L-20 -20 A28 28 0 0 0 -28 0 Z" fill="#a31c24" />
                  </g>
                  {/* Playing cards center-right */}
                  <g transform="translate(178 46) rotate(-8)">
                    <rect width="46" height="66" rx="5" fill="#faf7f0" stroke="#ded8c8" strokeWidth="1.2" />
                    <text x="7" y="16" fill="#17191c" fontSize="13" fontWeight="700" fontFamily="serif">A</text>
                    <text x="23" y="42" fill="#17191c" fontSize="24" textAnchor="middle" fontFamily="serif">♠</text>
                  </g>
                  <g transform="translate(206 52) rotate(10)">
                    <rect width="46" height="66" rx="5" fill="#faf7f0" stroke="#ded8c8" strokeWidth="1.2" />
                    <text x="7" y="16" fill="#b31d25" fontSize="13" fontWeight="700" fontFamily="serif">K</text>
                    <text x="23" y="42" fill="#b31d25" fontSize="24" textAnchor="middle" fontFamily="serif">♥</text>
                  </g>
                  {/* Gold chip foreground */}
                  <g transform="translate(248 128)">
                    <circle r="18" fill="#cfa842" stroke="#17140d" strokeWidth="2" strokeDasharray="4 3" />
                    <circle r="12" fill="none" stroke="#17140d" strokeWidth="1" opacity="0.55" />
                    <text x="0" y="4.5" fill="#12100b" fontSize="10" fontWeight="800" textAnchor="middle" fontFamily="monospace">50</text>
                  </g>
                  {/* Lucky 7 emblem top-left subtle */}
                  <rect x="128" y="20" width="26" height="32" rx="4" fill="#181c21" stroke="#cfa842" strokeWidth="1.2" opacity="0.92" />
                  <text x="141" y="43" fill="#e6c66a" fontSize="20" fontWeight="800" textAnchor="middle" fontFamily="serif">7</text>
                </svg>
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/60 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>Slots</span>
                  <span aria-hidden="true">·</span>
                  <span>Blackjack</span>
                  <span aria-hidden="true">·</span>
                  <span>Roulette</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Grand Salon Casino
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Spielgeld-Casino auf Deutsch mit 3-Walzen-Automat, Blackjack (3:2), europäischem Roulette, 5-Minuten-Tagen (+67 %-Ziel) und Sound-Effekten.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Bester Gewinn{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.casino.bestWin > 0
                        ? `+${Math.round(summary.casino.bestWin).toLocaleString('de-DE')} €`
                        : '0 €'}
                    </strong>
                  </span>
                  <span>
                    {summary.casino.totalRounds > 0
                      ? `Tag ${summary.casino.bestDay} · ${summary.casino.totalRounds} Runden`
                      : `Tag ${summary.casino.bestDay} · ${Math.round(summary.casino.currentBalance)} €`}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('casino') && !isAdminUser}
                  onClick={onSelectCasino}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-600 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('casino')
                      ? isAdminUser
                        ? 'Play Grand Salon (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Play Grand Salon'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 17: Pixelpfad 2D Jump'n'Run */}
          {!isGameHidden('pixelpfad') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('pixelpfad')}
            onFocus={() => onPrefetchGame?.('pixelpfad')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <div className="relative aspect-video w-full bg-[#38A2E8] overflow-hidden">
              {isAdminUser && isGameOffline('pixelpfad') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <svg
                viewBox="0 0 320 180"
                className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                aria-hidden="true"
                style={{ shapeRendering: 'crispEdges' }}
              >
                {/* Sky & Sun */}
                <rect x="0" y="0" width="320" height="180" fill="#38A2E8" />
                <rect x="0" y="90" width="320" height="90" fill="#9BDDF7" />
                <rect x="252" y="18" width="32" height="32" fill="#FEF08A" />
                <rect x="258" y="24" width="20" height="20" fill="#FFFFFF" />
                {/* Clouds */}
                <rect x="34" y="28" width="44" height="12" fill="#FFFFFF" />
                <rect x="42" y="20" width="28" height="10" fill="#FFFFFF" />
                <rect x="150" y="42" width="38" height="10" fill="#FFFFFF" />
                <rect x="158" y="34" width="22" height="8" fill="#FFFFFF" />
                {/* Far Hills */}
                <rect x="0" y="106" width="120" height="40" fill="#46A46C" />
                <rect x="16" y="92" width="84" height="16" fill="#46A46C" />
                <rect x="176" y="98" width="144" height="48" fill="#5CB58A" />
                {/* Ground */}
                <rect x="0" y="140" width="320" height="40" fill="#9A5B2C" />
                <rect x="0" y="138" width="320" height="10" fill="#49C24B" />
                <rect x="0" y="138" width="320" height="3" fill="#85E86A" />
                {/* Question Blocks & Brick */}
                <rect x="118" y="76" width="24" height="24" fill="#B85A34" />
                <rect x="142" y="76" width="24" height="24" fill="#F59E0B" />
                <rect x="149" y="82" width="10" height="4" fill="#FFFFFF" />
                <rect x="153" y="86" width="4" height="6" fill="#FFFFFF" />
                <rect x="153" y="94" width="4" height="3" fill="#FFFFFF" />
                <rect x="166" y="76" width="24" height="24" fill="#B85A34" />
                {/* Floating Coins */}
                <rect x="148" y="52" width="10" height="14" fill="#FACC15" />
                <rect x="151" y="55" width="4" height="8" fill="#FEF9C3" />
                <rect x="196" y="96" width="10" height="14" fill="#FACC15" />
                <rect x="199" y="99" width="4" height="8" fill="#FEF9C3" />
                {/* Warp Pipe */}
                <rect x="232" y="106" width="32" height="32" fill="#16A34A" />
                <rect x="228" y="98" width="40" height="12" fill="#22C55E" />
                <rect x="234" y="98" width="8" height="40" fill="#86EFAC" />
                {/* Goal Flag */}
                <rect x="288" y="42" width="5" height="96" fill="#E2E8F0" />
                <rect x="284" y="34" width="13" height="10" fill="#FACC15" />
                <rect x="293" y="48" width="22" height="16" fill="#10B981" />
                {/* Hero Lumo */}
                <g transform="translate(56 102)">
                  <rect x="6" y="0" width="16" height="8" fill="#0EA5A4" />
                  <rect x="18" y="2" width="6" height="4" fill="#FACC15" />
                  <rect x="6" y="8" width="14" height="10" fill="#FCD5B5" />
                  <rect x="14" y="10" width="3" height="3" fill="#0F172A" />
                  <rect x="0" y="18" width="24" height="6" fill="#EF4444" />
                  <rect x="4" y="22" width="16" height="10" fill="#2E231D" />
                  <rect x="4" y="32" width="6" height="4" fill="#5C3317" />
                  <rect x="14" y="32" width="6" height="4" fill="#5C3317" />
                </g>
                {/* Slime Enemy */}
                <g transform="translate(184 118)">
                  <rect x="2" y="2" width="20" height="16" fill="#A855F7" />
                  <rect x="6" y="6" width="4" height="4" fill="#FFFFFF" />
                  <rect x="14" y="6" width="4" height="4" fill="#FFFFFF" />
                  <rect x="7" y="7" width="2" height="2" fill="#0F172A" />
                  <rect x="15" y="7" width="2" height="2" fill="#0F172A" />
                  <rect x="2" y="16" width="6" height="4" fill="#5C3317" />
                  <rect x="16" y="16" width="6" height="4" fill="#5C3317" />
                </g>
              </svg>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-stone-950/50 to-transparent"
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>4 Welten</span>
                  <span aria-hidden="true">·</span>
                  <span>Power-ups &amp; Bonus</span>
                  <span aria-hidden="true">·</span>
                  <span>Touch-Steuerung</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Pixelpfad
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Klassisches 2D-Pixelart-Jump’n’Run mit eigenem Helden Lumo: Grasland, Höhle, Wüste &amp; Eiswelt, 5 Gegnertypen, Musik &amp; Multi-Touch-Buttons.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.pixelpfad.highScore.toLocaleString('de-DE')}
                    </strong>
                  </span>
                  <span>
                    {summary.pixelpfad.totalClears}/4 Welten · {summary.pixelpfad.totalCoins} Münzen
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('pixelpfad') && !isAdminUser}
                  onClick={onSelectPixelpfad}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-emerald-600 dark:hover:bg-emerald-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('pixelpfad')
                      ? isAdminUser
                        ? 'Pixelpfad spielen (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Pixelpfad spielen'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 18: Metro Dash 3D Endless Runner */}
          {!isGameHidden('metrodash') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('metrodash')}
            onFocus={() => onPrefetchGame?.('metrodash')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-colors hover:border-sky-500/60"
          >
            <div className="relative h-44 w-full overflow-hidden bg-gradient-to-b from-[#38bdf8] via-[#7dd3fc] to-[#e0f2fe]">
              {isAdminUser && isGameOffline('metrodash') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              <svg
                viewBox="0 0 400 180"
                className="h-full w-full"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="mdSky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284c7" />
                    <stop offset="65%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#bae6fd" />
                  </linearGradient>
                  <linearGradient id="mdBallast" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#64748b" />
                    <stop offset="100%" stopColor="#334155" />
                  </linearGradient>
                </defs>
                <rect width="400" height="180" fill="url(#mdSky)" />
                {/* City Skyline */}
                <g fill="#1e3a8a" opacity="0.28">
                  <rect x="0" y="54" width="44" height="60" />
                  <rect x="48" y="34" width="38" height="80" />
                  <rect x="92" y="62" width="34" height="52" />
                  <rect x="276" y="42" width="42" height="72" />
                  <rect x="322" y="26" width="38" height="88" />
                  <rect x="364" y="52" width="36" height="62" />
                </g>
                {/* Perspective Track Bed */}
                <polygon points="155,88 245,88 395,180 5,180" fill="url(#mdBallast)" />
                {/* Rails */}
                <g stroke="#e2e8f0" strokeWidth="2.5" opacity="0.9">
                  <line x1="168" y1="88" x2="62" y2="180" />
                  <line x1="184" y1="88" x2="112" y2="180" />
                  <line x1="194" y1="88" x2="178" y2="180" />
                  <line x1="206" y1="88" x2="222" y2="180" />
                  <line x1="216" y1="88" x2="288" y2="180" />
                  <line x1="232" y1="88" x2="338" y2="180" />
                </g>
                {/* Catenary Gantry */}
                <path d="M90,120 L90,34 L310,34 L310,120" fill="none" stroke="#334155" strokeWidth="4" />
                {/* Approaching Train on Left Lane */}
                <g>
                  <polygon points="122,72 172,72 162,130 92,130" fill="#ef4444" />
                  <rect x="116" y="76" width="46" height="22" rx="3" fill="#0f172a" />
                  <rect x="118" y="106" width="42" height="10" rx="2" fill="#f8fafc" opacity="0.9" />
                  <circle cx="116" cy="122" r="4" fill="#fef08a" />
                  <circle cx="152" cy="122" r="4" fill="#fef08a" />
                </g>
                {/* Gold Coins Arc */}
                <g fill="#facc15" stroke="#b45309" strokeWidth="1.5">
                  <circle cx="200" cy="108" r="5" />
                  <circle cx="200" cy="122" r="6" />
                  <circle cx="200" cy="138" r="7" />
                </g>
                {/* Runner Silhouette & Hoverboard on Right Lane */}
                <g>
                  <ellipse cx="268" cy="156" rx="18" ry="5" fill="#10b981" />
                  <rect x="260" y="128" width="16" height="18" rx="4" fill="#10b981" />
                  <circle cx="268" cy="119" r="7" fill="#fed7aa" />
                  <path d="M260,117 Q268,108 276,117" fill="#0f172a" />
                  <rect x="259" y="146" width="7" height="10" rx="2" fill="#1e3a8a" />
                  <rect x="270" y="146" width="7" height="10" rx="2" fill="#1e3a8a" />
                </g>
                {/* Top Corner Accent Badge */}
                <g transform="translate(14 14)">
                  <rect width="108" height="24" rx="12" fill="#0f172a" opacity="0.72" />
                  <text x="12" y="16" fill="#fef08a" fontSize="11" fontWeight="700" fontFamily="sans-serif">
                    3D RUNNER
                  </text>
                </g>
              </svg>
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-400">
                  <TrainFront className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>3D Arcade</span>
                  <span aria-hidden="true">·</span>
                  <span>Touch &amp; Tastatur</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Metro Dash 3D
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Rasender 3D-Endlosläufer auf drei Gleisen: Rampen, Zugdächer, Jetpack, Magnet, Hoverboards, 5 Skins &amp; Kontrolleur-Verfolgungsjagd.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Rekord{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.metrodash.highScore.toLocaleString('de-DE')}
                    </strong>
                  </span>
                  <span>
                    {summary.metrodash.bestDistanceM} m · {summary.metrodash.totalCoins} Münzen
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('metrodash') && !isAdminUser}
                  onClick={onSelectMetroDash}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-sky-600 dark:hover:bg-sky-500 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('metrodash')
                      ? isAdminUser
                        ? 'Metro Dash spielen (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Metro Dash spielen'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}

          {/* Card 19: Crown Clash Real-Time Card Arena */}
          {!isGameHidden('crownclash') && (
          <article
            onPointerEnter={() => onPrefetchGame?.('crownclash')}
            onFocus={() => onPrefetchGame?.('crownclash')}
            className="group flex flex-col rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden transition-colors hover:border-amber-500/60"
          >
            <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-blue-950 via-emerald-900 to-amber-900">
              {isAdminUser && isGameOffline('crownclash') && (
                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 shadow-xs">
                  Offline · Admin Preview
                </div>
              )}
              {!imgErrors.crownclash ? (
                <img
                  src="/src/assets/images/crown_clash_banner_1798037988248.jpg"
                  alt="Crown Clash medieval courtyard battle arena with two bridges and royal towers"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgErrors((prev) => ({ ...prev, crownclash: true }))
                  }
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Crown className="w-12 h-12 text-amber-300" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Echtzeit-Strategie</span>
                  <span aria-hidden="true">·</span>
                  <span>12 Karten</span>
                </div>
                <h3 className="font-display text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Crown Clash
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Taktische Zwei-Brücken-Arena mit Elixier, 8-Karten-Deck, Upgrades, 4 Arenen, Doppel-Elixier, Truhen &amp; smartem KI-Gegner.
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                  <span>
                    Trophäen{' '}
                    <strong className="text-stone-900 dark:text-stone-100">
                      {summary.crownclash.trophies}
                    </strong>
                  </span>
                  <span>
                    {summary.crownclash.wins} Siege · {summary.crownclash.totalCrowns} Kronen
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGameOffline('crownclash') && !isAdminUser}
                  onClick={onSelectCrownClash}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 dark:bg-stone-100 py-2.5 px-4 text-sm font-semibold text-white dark:text-stone-900 hover:bg-amber-600 dark:hover:bg-amber-500 dark:hover:text-stone-950 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <span>
                    {isGameOffline('crownclash')
                      ? isAdminUser
                        ? 'Crown Clash spielen (Admin Preview)'
                        : 'Temporarily Offline'
                      : 'Crown Clash spielen'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
          )}
        </div>
      </section>

      {/* Tiered Achievements & Badges Highlight Strip */}
      <section aria-label="Tiered badges showcase" className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-stone-200/70 dark:border-stone-800/70">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-100">
                Career Mastery Badges
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Level up 18 tiered badges from Bronze to Diamond across Chess &amp; Arcade worlds.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBadgesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Badge Cabinet ({unlockedBadgeCount}/{TIERED_BADGES.length})</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-stone-200/70 dark:bg-stone-800/70">
          {badgeItems.slice(0, 4).map(({ def, value, tier, nextTier, targetValue, progressPct }) => {
            const tierBadgeColors: Record<BadgeTier, string> = {
              none: 'text-stone-500 dark:text-stone-400 border-stone-200 dark:border-stone-700',
              bronze: 'text-amber-700 dark:text-amber-500 border-amber-500/50 bg-amber-500/10',
              silver: 'text-slate-600 dark:text-slate-300 border-slate-400/60 bg-slate-400/10',
              gold: 'text-yellow-600 dark:text-yellow-400 border-yellow-400/70 bg-yellow-400/12',
              diamond: 'text-cyan-600 dark:text-cyan-300 border-cyan-400/70 bg-cyan-400/15',
            };
            return (
              <div key={def.id} className="bg-white dark:bg-[#161614] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                    {def.title}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${tierBadgeColors[tier]}`}
                  >
                    {tier === 'none' ? 'Locked' : tier}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                  {def.description}
                </p>
                <div className="space-y-1 pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
                    <span>{value.toLocaleString()} {def.metricLabel}</span>
                    <span>{nextTier ? `${nextTier}: ${targetValue.toLocaleString()}` : 'MAX'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Arcade Challenges & XP Reward Locker (Clean Hairline Rows, Zero Nested Boxes) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        {/* Daily Arcade Challenges */}
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-stone-200/70 dark:border-stone-800/70">
            <div className="flex items-center gap-2.5">
              <Flame className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                Daily Challenges
              </h2>
            </div>
            <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {arcade.dailyDateKey}
            </span>
          </div>

          <div className="divide-y divide-stone-200/70 dark:divide-stone-800/70">
            {bonusQuest?.enabled &&
              bonusQuest.title.trim() &&
              bonusQuestStatus &&
              !isGameHidden(bonusQuest.game as SpotlightId) && (
              <div className="px-6 py-4 space-y-2.5 bg-amber-50/45 dark:bg-amber-950/15">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        Live Event Quest
                      </span>
                      <span aria-hidden="true" className="text-stone-400 text-xs">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {bonusQuest.title}
                      </span>
                      <span aria-hidden="true" className="text-stone-400 text-xs">
                        ·
                      </span>
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        {getGameLabel(bonusQuest.game)}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      {bonusQuest.description}
                    </p>
                  </div>

                  <div className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                    {bonusQuestStatus.completed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Completed · +{bonusQuest.rewardXp} XP</span>
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">
                        +{bonusQuest.rewardXp} XP
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-1.5 flex-1 rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        bonusQuestStatus.completed
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (Math.min(bonusQuestStatus.current, bonusQuest.target) /
                              Math.max(1, bonusQuest.target)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                    {Math.min(bonusQuestStatus.current, bonusQuest.target).toLocaleString()}/
                    {bonusQuest.target.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {visibleDailyChallenges.length === 0 && (
              <div className="px-6 py-6 text-xs text-stone-500 dark:text-stone-400">
                No daily challenges available while games are offline.
              </div>
            )}

            {visibleDailyChallenges.map((ch) => {
              const current = getChallengeMetricValue(arcade.dailyCounters, ch.metric);
              const clamped = Math.min(current, ch.target);
              const pct = Math.min(100, Math.round((clamped / ch.target) * 100));
              const done = arcade.claimedChallengeIds.includes(ch.id) || current >= ch.target;
              return (
                <div key={ch.id} className="px-6 py-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                          {ch.title}
                        </span>
                        <span aria-hidden="true" className="text-stone-400 text-xs">
                          ·
                        </span>
                        <span className="text-xs text-stone-500 dark:text-stone-400">
                          {getGameLabel(ch.game)}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 dark:text-stone-400">{ch.description}</p>
                    </div>

                    <div className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Completed · +{ch.rewardXp} XP</span>
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">+{ch.rewardXp} XP</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          done ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums shrink-0">
                      {clamped.toLocaleString()}/{ch.target.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Arcade Reward Locker */}
        <div className="rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614] overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-stone-200/70 dark:border-stone-800/70">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-stone-900 dark:text-stone-100">
                XP Unlockables Locker
              </h2>
            </div>
            <span className="font-mono text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {arcade.unlockedIds.length}/{ARCADE_UNLOCKABLES.length} unlocked · {arcade.xp.toLocaleString()} XP
            </span>
          </div>

          {promoDrop?.active && promoDrop.code && promoDrop.rewardXp > 0 && (
            <div className="px-6 py-3 border-b border-stone-200/70 dark:border-stone-800/70 bg-emerald-50/45 dark:bg-emerald-950/20 space-y-2">
              <form onSubmit={handleRedeemPromo} className="flex flex-wrap items-center gap-2">
                <Gift className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={promoInput}
                  maxLength={24}
                  disabled={promoAlreadyClaimed}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder={promoAlreadyClaimed ? `Claimed ${promoDrop.code}` : 'Enter promo drop code'}
                  aria-label="Promo drop code"
                  className="flex-1 min-w-[140px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1.5 font-mono text-xs uppercase text-stone-900 dark:text-stone-100 placeholder:text-stone-400 disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  disabled={promoAlreadyClaimed || !promoInput.trim()}
                  className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {promoAlreadyClaimed ? 'Claimed' : `Redeem (+${promoDrop.rewardXp} XP)`}
                </button>
              </form>
              {promoFeedback && (
                <p
                  className={`text-xs font-medium ${
                    promoFeedback.ok
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {promoFeedback.text}
                </p>
              )}
            </div>
          )}

          {unlockFeedback && (
            <div className="px-6 py-2.5 border-b border-stone-200/70 dark:border-stone-800/70 bg-stone-50 dark:bg-stone-900/60 text-xs font-medium text-stone-800 dark:text-stone-200">
              {unlockFeedback}
            </div>
          )}

          {/* Category / Game Filter Bar */}
          <div className="px-6 py-3 border-b border-stone-200/70 dark:border-stone-800/70 bg-stone-50/50 dark:bg-stone-900/30 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'fx-titles', label: 'FX & Titles' },
                { id: 'chess', label: 'Chess' },
                { id: 'pool', label: 'Pool 2.0' },
                { id: 'ski', label: 'Cork7 Ski' },
                { id: 'drift', label: 'Apex Drift' },
                { id: 'striker', label: 'Striker 3D' },
                { id: 'referee', label: 'Referee Sim' },
                { id: 'brawl', label: 'Brawl' },
                { id: 'sketch', label: 'SketchRush' },
                { id: 'hookshot', label: 'Hookshot' },
                { id: 'autobahn', label: 'Autobahn' },
                { id: 'batcave', label: 'Bat Cave' },
                { id: 'blockblast', label: 'Block Blast' },
                { id: 'brickblitz', label: 'Brick Blitz' },
                { id: 'dinorunner', label: 'Dino Runner' },
                { id: 'heist', label: 'Metro Heist' },
              ] as const
            )
              .filter(
                (tab) =>
                  tab.id === 'all' ||
                  tab.id === 'fx-titles' ||
                  !isGameHidden(tab.id as SpotlightId)
              )
              .map((tab) => {
                const isFxCategory = (cat: string) =>
                  cat === 'chess-victory-fx' ||
                  cat === 'chess-montage-style' ||
                  cat === 'profile-title' ||
                  cat === 'streak-freeze';
                const visibleAllUnlockables = ARCADE_UNLOCKABLES.filter(
                  (u) => isFxCategory(u.category) || !isGameHidden(u.game as SpotlightId)
                );
                const itemsForTab =
                  tab.id === 'all'
                    ? visibleAllUnlockables
                    : tab.id === 'fx-titles'
                      ? ARCADE_UNLOCKABLES.filter((u) => isFxCategory(u.category))
                      : ARCADE_UNLOCKABLES.filter((u) => u.game === tab.id);
                const unlockedCount = itemsForTab.filter((u) =>
                  arcade.unlockedIds.includes(u.id)
                ).length;
                const active = lockerFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLockerFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-500'
                        : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-emerald-100' : 'text-stone-400 dark:text-stone-500'
                      }`}
                    >
                      {unlockedCount}/{itemsForTab.length}
                    </span>
                  </button>
                );
              })}
          </div>

          <div className="max-h-[460px] overflow-y-auto divide-y divide-stone-200/70 dark:divide-stone-800/70">
            {(lockerFilter === 'all'
              ? ARCADE_UNLOCKABLES.filter(
                  (item) =>
                    item.category === 'chess-victory-fx' ||
                    item.category === 'chess-montage-style' ||
                    item.category === 'profile-title' ||
                    item.category === 'streak-freeze' ||
                    !isGameHidden(item.game as SpotlightId)
                )
              : lockerFilter === 'fx-titles'
                ? ARCADE_UNLOCKABLES.filter(
                    (item) =>
                      item.category === 'chess-victory-fx' ||
                      item.category === 'chess-montage-style' ||
                      item.category === 'profile-title' ||
                      item.category === 'streak-freeze'
                  )
                : ARCADE_UNLOCKABLES.filter(
                    (item) => item.game === lockerFilter && !isGameHidden(item.game as SpotlightId)
                  )
            ).map((item) => {
              const isConsumable = item.category === 'streak-freeze';
              const unlocked = !isConsumable && arcade.unlockedIds.includes(item.id);
              const canAfford = arcade.xp >= item.costXp;
              const isEquipable =
                item.category === 'chess-victory-fx' ||
                item.category === 'chess-montage-style' ||
                item.category === 'profile-title';
              const isEquipped =
                (item.category === 'chess-victory-fx' && arcade.equippedVictoryFx === item.targetId) ||
                (item.category === 'chess-montage-style' &&
                  arcade.equippedMontageStyle === item.targetId) ||
                (item.category === 'profile-title' && arcade.equippedTitleId === item.targetId);
              const swatchBg = item.previewHex
                ? `linear-gradient(135deg, ${item.previewHex[0]} 50%, ${item.previewHex[1]} 50%)`
                : undefined;

              return (
                <div
                  key={item.id}
                  className={`w-full flex items-center justify-between gap-4 px-6 py-3.5 transition-colors ${
                    unlocked
                      ? 'bg-emerald-50/35 dark:bg-emerald-950/15'
                      : 'hover:bg-stone-50 dark:hover:bg-stone-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {swatchBg && (
                      <span
                        className="h-7 w-7 rounded-lg border border-stone-300/80 dark:border-stone-700 shrink-0 shadow-xs"
                        style={{ background: swatchBg }}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {item.name}
                        </span>
                        <span className="rounded border border-stone-200 dark:border-stone-700 bg-stone-100/80 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-600 dark:text-stone-300 shrink-0">
                          {isConsumable
                            ? `${arcade.streakFreezes} owned`
                            : isEquipable
                              ? item.category === 'chess-victory-fx'
                                ? 'Victory FX'
                                : item.category === 'chess-montage-style'
                                  ? 'Montage FX'
                                  : 'Title'
                              : getGameLabel(item.game)}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                    {unlocked && isEquipable ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleEquipCosmetic(
                            item.category as 'chess-victory-fx' | 'chess-montage-style' | 'profile-title',
                            item.targetId,
                            item.name
                          )
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isEquipped
                            ? 'bg-emerald-700 text-white'
                            : 'border border-emerald-600/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                        }`}
                      >
                        {isEquipped ? 'Equipped' : 'Equip'}
                      </button>
                    ) : unlocked ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                        <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Owned</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUnlock(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors ${
                          canAfford
                            ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                            : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{canAfford ? `Unlock · ${item.costXp} XP` : `${item.costXp} XP`}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Full Tiered Badges Cabinet Modal */}
      {badgesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4"
          onClick={() => setBadgesModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="badges-modal-title"
            className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] shadow-2xl animate-chess-modal overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-stone-200/80 dark:border-stone-800">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-amber-500" aria-hidden="true" />
                <div>
                  <h2
                    id="badges-modal-title"
                    className="font-display text-lg font-bold text-stone-900 dark:text-stone-100"
                  >
                    Tiered Career Badges ({unlockedBadgeCount}/{TIERED_BADGES.length})
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Progress badges through Bronze, Silver, Gold, and Diamond tiers.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBadgesModalOpen(false)}
                aria-label="Close badges cabinet"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/30 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${TIERED_BADGES.length})` },
                  { id: 'tactics', label: 'Tactics' },
                  { id: 'chess', label: 'Chess' },
                  { id: 'mastery', label: 'Mastery' },
                  { id: 'arcade', label: 'Arcade Worlds' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBadgeFilter(tab.id)}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                    badgeFilter === tab.id
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {badgeItems
                .filter((b) => badgeFilter === 'all' || b.def.category === badgeFilter)
                .map(({ def, value, tier, nextTier, targetValue, progressPct }) => {
                  const frameClass: Record<BadgeTier, string> = {
                    none: 'border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/40',
                    bronze: 'border-amber-600/45 bg-amber-50/40 dark:bg-amber-950/20',
                    silver: 'border-slate-400/60 bg-slate-100/50 dark:bg-slate-800/40',
                    gold: 'border-yellow-400/75 bg-yellow-50/50 dark:bg-yellow-950/25',
                    diamond: 'border-cyan-400/80 bg-cyan-50/50 dark:bg-cyan-950/25',
                  };
                  const pillClass: Record<BadgeTier, string> = {
                    none: 'text-stone-500 dark:text-stone-400 bg-stone-200/70 dark:bg-stone-800',
                    bronze: 'text-amber-800 dark:text-amber-300 bg-amber-200/70 dark:bg-amber-900/50',
                    silver: 'text-slate-700 dark:text-slate-200 bg-slate-200/80 dark:bg-slate-700',
                    gold: 'text-yellow-800 dark:text-yellow-300 bg-yellow-200/80 dark:bg-yellow-900/50',
                    diamond: 'text-cyan-800 dark:text-cyan-200 bg-cyan-200/80 dark:bg-cyan-900/50',
                  };
                  return (
                    <div
                      key={def.id}
                      className={`rounded-xl border p-4 space-y-2.5 ${frameClass[tier]}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                            {def.title}
                          </h3>
                          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                            {def.description}
                          </p>
                        </div>
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase shrink-0 ${pillClass[tier]}`}
                        >
                          {tier === 'none' ? 'Locked' : tier}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                          <span>{value.toLocaleString()} {def.metricLabel}</span>
                          <span>
                            {nextTier
                              ? `Next (${nextTier}): ${targetValue.toLocaleString()}`
                              : 'Diamond Maxed'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
