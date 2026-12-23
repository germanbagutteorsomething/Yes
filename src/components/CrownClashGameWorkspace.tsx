import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Coins,
  Crown,
  Eye,
  Gift,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  CROWN_CLASH_ARENA_MAP,
  CROWN_CLASH_ARENAS,
  CROWN_CLASH_CARD_MAP,
  CROWN_CLASH_CARDS,
  DEFAULT_CROWN_CLASH_DECK,
  getAverageElixir,
  getCardUpgradeCost,
  MAX_CARD_LEVEL,
} from '../data/crownClashCards';
import { type CrownClashCameraMode, CrownClashEngine } from '../engine/crownClashEngine';
import type {
  CrownClashArenaId,
  CrownClashCardId,
  CrownClashChestReward,
  CrownClashHudSnapshot,
  CrownClashMatchResult,
  CrownClashMenuTab,
  CrownClashProgressStats,
} from '../types/crownclash';
import { crownClashAudio } from '../utils/crownClashAudio';
import {
  buyCrownClashChest,
  CROWN_CLASH_CHEST_BUY_COST,
  loadCrownClashProgress,
  openCrownClashChest,
  recordCrownClashMatch,
  saveCrownClashAudioPrefs,
  saveCrownClashDeck,
  selectCrownClashArena,
  upgradeCrownClashCard,
} from '../utils/storage';
import { CrownClashCardArt } from './CrownClashCardArt';
import { useFullscreen } from '../hooks/useFullscreen';

interface CrownClashGameWorkspaceProps {
  onBackToHub: () => void;
}

const BANNER_IMG_SRC = '/src/assets/images/crown_clash_banner_1798037988248.jpg';
const EMBLEM_IMG_SRC = '/src/assets/images/crown_clash_emblem_1798037986765.jpg';

const INITIAL_HUD: CrownClashHudSnapshot = {
  phase: 'menu',
  timeRemainingSec: 180,
  isOvertime: false,
  isDoubleElixir: false,
  playerElixir: 5,
  maxElixir: 10,
  playerCrowns: 0,
  enemyCrowns: 0,
  enemyName: 'Sir Aldric',
  arenaId: 'courtyard',
  hand: DEFAULT_CROWN_CLASH_DECK.slice(0, 4),
  nextCard: DEFAULT_CROWN_CLASH_DECK[4],
  selectedHandIndex: null,
  playerTowersAlive: { king: true, left: true, right: true },
  enemyTowersAlive: { king: true, left: true, right: true },
  enemyTowerHpTotal: 6100,
  playerTowerHpTotal: 6100,
  muted: false,
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const CrownClashGameWorkspace: React.FC<CrownClashGameWorkspaceProps> = ({
  onBackToHub,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CrownClashEngine | null>(null);
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();

  const [progress, setProgress] = useState<CrownClashProgressStats>(() =>
    loadCrownClashProgress()
  );
  const [hud, setHud] = useState<CrownClashHudSnapshot>(() => ({
    ...INITIAL_HUD,
    arenaId: loadCrownClashProgress().selectedArena,
    muted: !loadCrownClashProgress().soundEnabled,
  }));
  const [menuTab, setMenuTab] = useState<CrownClashMenuTab>('battle');
  const [cameraMode, setCameraMode] = useState<CrownClashCameraMode>('angled');
  const [lastResult, setLastResult] = useState<CrownClashMatchResult | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const [emblemError, setEmblemError] = useState(false);

  // Deck builder swap state
  const [selectedSwapCard, setSelectedSwapCard] = useState<CrownClashCardId | null>(null);
  const [chestToast, setChestToast] = useState<string | null>(null);
  const [chestModalReward, setChestModalReward] = useState<{
    reward: CrownClashChestReward;
    chestKind: 'wooden' | 'silver' | 'golden';
  } | null>(null);

  // Pointer drag state for silky card drag-to-deploy on mouse & iPad touch
  const [draggingCardIdx, setDraggingCardIdx] = useState<number | null>(null);
  const dragIdxRef = useRef<number | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const saved = loadCrownClashProgress();
    crownClashAudio.setEnabled(saved.soundEnabled);

    const engine = new CrownClashEngine(container, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchEnd: (result) => {
        const next = recordCrownClashMatch(result);
        setProgress(next);
        setLastResult(result);
      },
    });
    engine.setArenaPreview(saved.selectedArena);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 70);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!chestToast) return;
    const t = window.setTimeout(() => setChestToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [chestToast]);

  const activeArena = useMemo(
    () => CROWN_CLASH_ARENA_MAP.get(progress.selectedArena) ?? CROWN_CLASH_ARENAS[0],
    [progress.selectedArena]
  );

  const avgElixir = useMemo(() => getAverageElixir(progress.deck), [progress.deck]);
  const unlockedReserve = useMemo(
    () => CROWN_CLASH_CARDS.filter((c) => progress.unlockedCards.includes(c.id) && !progress.deck.includes(c.id)),
    [progress.unlockedCards, progress.deck]
  );
  const lockedCards = useMemo(
    () => CROWN_CLASH_CARDS.filter((c) => !progress.unlockedCards.includes(c.id)),
    [progress.unlockedCards]
  );

  const handleStartBattle = useCallback(() => {
    setLastResult(null);
    setDraggingCardIdx(null);
    dragIdxRef.current = null;
    const latest = loadCrownClashProgress();
    setProgress(latest);
    engineRef.current?.startMatch({
      arenaId: latest.selectedArena,
      deck: latest.deck,
      cardLevels: latest.cardLevels,
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextEnabled = hud.muted;
    const next = saveCrownClashAudioPrefs(nextEnabled);
    setProgress(next);
    engineRef.current?.setMuted(!nextEnabled);
  }, [hud.muted]);

  const handleToggleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next: CrownClashCameraMode = prev === 'angled' ? 'overhead' : 'angled';
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleReturnToMenu = useCallback(() => {
    setLastResult(null);
    setDraggingCardIdx(null);
    dragIdxRef.current = null;
    engineRef.current?.returnToMenu();
  }, []);

  const handleSelectArena = useCallback((arenaId: CrownClashArenaId) => {
    const next = selectCrownClashArena(arenaId);
    setProgress(next);
    engineRef.current?.setArenaPreview(arenaId);
  }, []);

  const handleDeckCardClick = useCallback(
    (cardId: CrownClashCardId) => {
      if (!progress.unlockedCards.includes(cardId)) {
        setChestToast('Diese Karte musst du erst in Truhen ziehen!');
        crownClashAudio.unlock();
        return;
      }
      if (!selectedSwapCard) {
        setSelectedSwapCard(cardId);
        return;
      }
      if (selectedSwapCard === cardId) {
        setSelectedSwapCard(null);
        return;
      }
      const inDeckA = progress.deck.includes(selectedSwapCard);
      const inDeckB = progress.deck.includes(cardId);
      if (inDeckA === inDeckB) {
        setSelectedSwapCard(cardId);
        return;
      }
      const nextDeck = progress.deck.map((id) =>
        id === (inDeckA ? selectedSwapCard : cardId) ? (inDeckA ? cardId : selectedSwapCard) : id
      );
      const next = saveCrownClashDeck(nextDeck);
      setProgress(next);
      setSelectedSwapCard(null);
    },
    [progress.deck, progress.unlockedCards, selectedSwapCard]
  );

  const handleUpgradeCard = useCallback((cardId: CrownClashCardId) => {
    const next = upgradeCrownClashCard(cardId);
    if (!next) return;
    setProgress(next);
    crownClashAudio.unlock();
    crownClashAudio.playDeploy();
  }, []);

  const handleOpenChest = useCallback((kind: 'wooden' | 'silver' | 'golden') => {
    const res = openCrownClashChest(kind);
    if (!res) return;
    setProgress(res.progress);
    crownClashAudio.unlock();
    if (res.isNewUnlock) {
      crownClashAudio.playVictory();
    } else {
      crownClashAudio.playDoubleElixir();
    }
    setChestModalReward({ reward: res, chestKind: kind });
  }, []);

  const handleBuyChest = useCallback((kind: 'silver' | 'golden') => {
    const res = buyCrownClashChest(kind);
    if (!res) return;
    setProgress(res.progress);
    crownClashAudio.unlock();
    if (res.isNewUnlock) {
      crownClashAudio.playVictory();
    } else {
      crownClashAudio.playDoubleElixir();
    }
    setChestModalReward({ reward: res, chestKind: kind });
  }, []);

  // Keyboard shortcuts during battle & fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (hud.phase === 'menu' || hud.phase === 'result') return;
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        engineRef.current?.selectCard(Number(e.key) - 1);
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (hud.selectedHandIndex !== null && e.key === 'Escape') {
          engineRef.current?.selectCard(null);
        } else if (hud.phase === 'battle') {
          engineRef.current?.setPaused(true);
        } else if (hud.phase === 'paused') {
          engineRef.current?.setPaused(false);
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, hud.selectedHandIndex, handleToggleMute, toggleFullscreen]);

  // Global pointer listeners while dragging a card onto the arena
  useEffect(() => {
    if (draggingCardIdx === null) return;
    const onMove = (e: PointerEvent) => {
      engineRef.current?.setHoverFromClient(e.clientX, e.clientY, true);
    };
    const onUp = (e: PointerEvent) => {
      const idx = dragIdxRef.current;
      if (idx !== null) {
        engineRef.current?.tryDeployAtClient(e.clientX, e.clientY, idx);
      }
      dragIdxRef.current = null;
      setDraggingCardIdx(null);
      engineRef.current?.clearHover();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingCardIdx]);

  const handleCardPointerDown = (idx: number, e: React.PointerEvent) => {
    e.stopPropagation();
    const cardId = hud.hand[idx];
    const card = CROWN_CLASH_CARD_MAP.get(cardId);
    if (!card || hud.phase !== 'battle') return;
    engineRef.current?.selectCard(idx);
    dragIdxRef.current = idx;
    setDraggingCardIdx(idx);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'battle' || hud.selectedHandIndex === null) return;
    engineRef.current?.setHoverFromClient(e.clientX, e.clientY, false);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'battle' || hud.selectedHandIndex === null) return;
    engineRef.current?.tryDeployAtClient(e.clientX, e.clientY);
  };

  const totalChests =
    progress.chests.wooden + progress.chests.silver + progress.chests.golden;

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col h-[100dvh] w-screen overflow-hidden bg-stone-950 text-stone-100 select-none'
          : 'relative flex flex-col h-[100dvh] w-full overflow-hidden bg-stone-950 text-stone-100 select-none'
      }
    >
      {/* Compact Top Bar (active in battle & paused) */}
      {hud.phase !== 'menu' && (
        <header className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 py-2 border-b border-stone-800/90 bg-stone-900/95">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleReturnToMenu}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800/90 hover:bg-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-100 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <div className="flex items-center gap-2 text-xs text-stone-300 truncate">
              <span className="font-semibold text-rose-400 truncate">{hud.enemyName}</span>
              <span aria-hidden="true" className="text-stone-600">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-300 shrink-0">
                <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                {hud.playerCrowns}–{hud.enemyCrowns}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`font-mono tabular-nums text-xs sm:text-sm font-bold px-2.5 py-1 rounded-md border whitespace-nowrap ${
                hud.isOvertime
                  ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                  : hud.isDoubleElixir
                    ? 'border-fuchsia-500/60 bg-fuchsia-500/20 text-fuchsia-300'
                    : 'border-stone-700 bg-stone-800 text-stone-100'
              }`}
            >
              {hud.isOvertime ? 'OT ' : hud.isDoubleElixir ? '2× ' : ''}
              {formatClock(hud.timeRemainingSec)}
            </div>
            <button
              type="button"
              onClick={handleToggleCamera}
              aria-label="Toggle 3D camera angle"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 px-2 py-1.5 text-xs font-semibold text-stone-100 whitespace-nowrap transition-colors"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{cameraMode === 'angled' ? '3D' : 'High'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="p-2 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4 text-amber-300" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            {hud.phase === 'battle' && (
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(true)}
                aria-label="Pause battle"
                className="p-2 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
              >
                <Pause className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main 3D WebGL Arena Mount */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center bg-stone-950 overflow-hidden">
        <div
          ref={mountRef}
          data-touch-control="true"
          onPointerMove={handleCanvasPointerMove}
          onPointerDown={handleCanvasPointerDown}
          className={`w-full h-full touch-none ${
            hud.phase === 'battle' && hud.selectedHandIndex !== null ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />

        {/* MENU OVERLAY */}
        {hud.phase === 'menu' && (
          <div className="absolute inset-0 z-20 flex flex-col bg-stone-950/92 overflow-hidden">
            {/* Menu Top Strip */}
            <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 border-b border-stone-800 bg-stone-900/90">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onBackToHub}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-100 whitespace-nowrap shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Arcade Hub</span>
                </button>
                <span className="font-display font-bold text-base sm:text-lg tracking-tight text-amber-300 whitespace-nowrap truncate">
                  Crown Clash
                </span>
              </div>

              <div className="flex items-center gap-3 sm:gap-5 text-xs sm:text-sm font-mono tabular-nums shrink-0">
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                  <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  {progress.trophies}
                </span>
                <span className="inline-flex items-center gap-1.5 text-yellow-300 font-bold">
                  <Coins className="w-4 h-4 text-yellow-400" aria-hidden="true" />
                  {progress.gold}
                </span>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                  className="p-2 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
                >
                  {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                  aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                  className="p-2 rounded-lg border border-stone-700 bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4 text-amber-300" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Menu Tab Content */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 max-w-5xl w-full mx-auto">
              {chestToast && (
                <div className="mb-4 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 text-center">
                  {chestToast}
                </div>
              )}

              {/* BATTLE TAB */}
              {menuTab === 'battle' && (
                <div className="space-y-6">
                  <div className="relative rounded-2xl overflow-hidden border border-stone-800 bg-stone-900 min-h-[250px] sm:min-h-[310px] flex items-end">
                    {!bannerError ? (
                      <img
                        src={BANNER_IMG_SRC}
                        alt="Crown Clash sunlit medieval battle arena"
                        referrerPolicy="no-referrer"
                        onError={() => setBannerError(true)}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-stone-900 to-blue-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/60 to-transparent" />

                    <div className="relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-amber-400/70 bg-blue-950 shrink-0 flex items-center justify-center">
                          {!emblemError ? (
                            <img
                              src={EMBLEM_IMG_SRC}
                              alt="Crown Clash royal emblem"
                              referrerPolicy="no-referrer"
                              onError={() => setEmblemError(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Crown className="w-9 h-9 text-amber-400" aria-hidden="true" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-amber-300">
                            Arena {activeArena.index} · {activeArena.aiName}
                          </p>
                          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
                            {activeArena.name}
                          </h1>
                          <p className="text-xs sm:text-sm text-stone-300 tabular-nums">
                            {progress.wins} W · {progress.losses} L · {progress.totalCrowns} Crowns
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleStartBattle}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] px-7 py-3.5 text-sm sm:text-base font-bold text-stone-950 transition-all whitespace-nowrap shrink-0"
                      >
                        <Swords className="w-5 h-5" aria-hidden="true" />
                        <span>Play Battle</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Battle Deck Summary */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-stone-100">
                        Active Battle Deck
                        <span className="ml-2 text-xs font-normal text-stone-400 font-mono tabular-nums">
                          Avg {avgElixir} Elixir
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMenuTab('deck')}
                        className="text-xs font-semibold text-amber-400 hover:text-amber-300 whitespace-nowrap"
                      >
                        Edit Deck
                      </button>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                      {progress.deck.map((cardId) => {
                        const card = CROWN_CLASH_CARD_MAP.get(cardId);
                        if (!card) return null;
                        const lvl = progress.cardLevels[cardId] ?? 1;
                        return (
                          <button
                            key={cardId}
                            type="button"
                            onClick={() => setMenuTab('deck')}
                            style={{ background: card.cardBg }}
                            className="relative flex flex-col items-center rounded-xl border border-stone-700/80 hover:border-amber-400/80 p-2 transition-colors"
                          >
                            <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-fuchsia-600 text-[11px] font-bold text-white flex items-center justify-center font-mono">
                              {card.cost}
                            </span>
                            <div className="w-11 h-11 sm:w-12 sm:h-12">
                              <CrownClashCardArt cardId={cardId} />
                            </div>
                            <span className="text-[11px] font-semibold text-white truncate max-w-full mt-1">
                              {card.shortName}
                            </span>
                            <span className="text-[10px] font-mono text-amber-200/90 tabular-nums">
                              Lv {lvl}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* DECK TAB */}
              {menuTab === 'deck' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-xl font-bold text-white">Battle Deck & Upgrades</h2>
                      <p className="text-xs text-stone-400">
                        {selectedSwapCard
                          ? `Select a card from the other row to swap with ${CROWN_CLASH_CARD_MAP.get(selectedSwapCard)?.name ?? selectedSwapCard}.`
                          : 'Tap a deck card and a reserve card to swap. Upgrade cards with Gold.'}
                      </p>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-fuchsia-300 font-semibold">
                      Avg Elixir: {avgElixir}
                    </div>
                  </div>

                  {/* Active 8 Cards */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-stone-300">Active Deck (8)</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {progress.deck.map((cardId) => {
                        const card = CROWN_CLASH_CARD_MAP.get(cardId);
                        if (!card) return null;
                        const lvl = progress.cardLevels[cardId] ?? 1;
                        const upgCost = getCardUpgradeCost(lvl);
                        const canUpgrade = lvl < MAX_CARD_LEVEL && progress.gold >= upgCost;
                        const isPicked = selectedSwapCard === cardId;
                        return (
                          <div
                            key={cardId}
                            className={`flex flex-col rounded-xl border p-3 bg-stone-900 transition-colors ${
                              isPicked ? 'border-amber-400 ring-1 ring-amber-400' : 'border-stone-800'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleDeckCardClick(cardId)}
                              className="flex items-center gap-3 text-left"
                            >
                              <div
                                style={{ background: card.cardBg }}
                                className="relative w-14 h-14 rounded-xl border border-stone-700 shrink-0 p-1"
                              >
                                <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-fuchsia-600 text-[11px] font-bold text-white flex items-center justify-center font-mono">
                                  {card.cost}
                                </span>
                                <CrownClashCardArt cardId={cardId} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white truncate">{card.name}</div>
                                <div className="text-[11px] text-stone-400 truncate">
                                  {card.role} · Lv {lvl}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={!canUpgrade}
                              onClick={() => handleUpgradeCard(cardId)}
                              className={`mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                lvl >= MAX_CARD_LEVEL
                                  ? 'bg-stone-800 text-stone-500 cursor-default'
                                  : canUpgrade
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                              }`}
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{lvl >= MAX_CARD_LEVEL ? 'Max Level' : `Upgrade · ${upgCost}g`}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unlocked Reserve Cards */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-stone-300">
                        Freigeschaltete Reserve ({unlockedReserve.length})
                      </div>
                      <span className="text-[11px] text-stone-400">
                        Antippen zum Tauschen mit dem aktiven Deck
                      </span>
                    </div>

                    {unlockedReserve.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-stone-800 bg-stone-900/40 p-4 text-center space-y-2">
                        <p className="text-xs text-stone-400">
                          Alle deine freigeschalteten Karten befinden sich bereits im aktiven Deck (8/8).
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuTab('shop')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1.5 text-xs font-semibold transition-colors"
                        >
                          <Gift className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                          <span>Mehr Karten in Truhen ziehen</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {unlockedReserve.map((card) => {
                          const lvl = progress.cardLevels[card.id] ?? 1;
                          const upgCost = getCardUpgradeCost(lvl);
                          const canUpgrade = lvl < MAX_CARD_LEVEL && progress.gold >= upgCost;
                          const isPicked = selectedSwapCard === card.id;
                          return (
                            <div
                              key={card.id}
                              className={`flex flex-col rounded-xl border p-3 bg-stone-900/70 transition-colors ${
                                isPicked ? 'border-amber-400 ring-1 ring-amber-400' : 'border-stone-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleDeckCardClick(card.id)}
                                className="flex items-center gap-3 text-left"
                              >
                                <div
                                  style={{ background: card.cardBg }}
                                  className="relative w-14 h-14 rounded-xl border border-stone-700 shrink-0 p-1"
                                >
                                  <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-fuchsia-600 text-[11px] font-bold text-white flex items-center justify-center font-mono">
                                    {card.cost}
                                  </span>
                                  <CrownClashCardArt cardId={card.id} />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-white truncate">{card.name}</div>
                                  <div className="text-[11px] text-stone-400 truncate">
                                    {card.role} · Lv {lvl}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                disabled={!canUpgrade}
                                onClick={() => handleUpgradeCard(card.id)}
                                className={`mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                  lvl >= MAX_CARD_LEVEL
                                    ? 'bg-stone-800 text-stone-500 cursor-default'
                                    : canUpgrade
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                                }`}
                              >
                                <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{lvl >= MAX_CARD_LEVEL ? 'Max Level' : `Upgrade · ${upgCost}g`}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Locked Cards to Draw */}
                  <div className="space-y-2 pt-2 border-t border-stone-800">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-stone-400 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                        <span>
                          Noch zu ziehen ({lockedCards.length} von {CROWN_CLASH_CARDS.length})
                        </span>
                      </div>
                      {lockedCards.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMenuTab('shop')}
                          className="text-xs text-amber-400 hover:text-amber-300 font-semibold"
                        >
                          In Truhen ziehen →
                        </button>
                      )}
                    </div>

                    {lockedCards.length === 0 ? (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-center text-xs text-emerald-300 font-semibold">
                        🎉 Du hast alle 20 Karten im Spiel freigeschaltet!
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {lockedCards.map((card) => (
                          <div
                            key={card.id}
                            className="flex flex-col rounded-xl border border-stone-800/80 p-3 bg-stone-950/60 opacity-80 hover:opacity-100 transition-opacity"
                          >
                            <div className="flex items-center gap-3 text-left">
                              <div
                                style={{ background: '#292524' }}
                                className="relative w-14 h-14 rounded-xl border border-stone-800 shrink-0 p-1 opacity-60 grayscale"
                              >
                                <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-stone-800 text-[11px] font-bold text-stone-400 flex items-center justify-center font-mono">
                                  {card.cost}
                                </span>
                                <CrownClashCardArt cardId={card.id} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-stone-300 truncate flex items-center gap-1">
                                  <span>{card.name}</span>
                                  <Lock className="w-3 h-3 text-amber-400/80 shrink-0" aria-hidden="true" />
                                </div>
                                <div className="text-[11px] text-stone-500 truncate">
                                  {card.role} · {card.rarity}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setMenuTab('shop')}
                              className="mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-amber-300/90 border border-amber-500/20 transition-colors whitespace-nowrap"
                            >
                              <Gift className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                              <span>In Truhen ziehen</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ARENAS TAB */}
              {menuTab === 'arenas' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">Arenas</h2>
                    <p className="text-xs text-stone-400">
                      Best trophies: <span className="font-mono text-amber-300">{progress.bestTrophies}</span>. Higher arenas bring stronger rivals and richer Gold rewards.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {CROWN_CLASH_ARENAS.map((arena) => {
                      const unlocked = progress.trophies >= arena.trophiesRequired;
                      const selected = progress.selectedArena === arena.id;
                      return (
                        <div
                          key={arena.id}
                          className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                            selected
                              ? 'border-amber-400 bg-stone-900'
                              : 'border-stone-800 bg-stone-900/70'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono text-stone-400">
                                Arena {arena.index} · {arena.trophiesRequired}+ Trophies
                              </span>
                              {!unlocked && <Lock className="w-4 h-4 text-stone-500" aria-hidden="true" />}
                              {selected && <Check className="w-4 h-4 text-amber-400" aria-hidden="true" />}
                            </div>
                            <h3 className="font-display text-lg font-bold text-white">{arena.name}</h3>
                            <p className="text-xs text-stone-400">
                              Rival: {arena.aiName} (Lv {arena.aiCardLevel}) · Win +{arena.rewardGoldWin}g / +{arena.rewardTrophiesWin} trophies
                            </p>
                            {/* Palette preview strip */}
                            <div className="flex h-3 rounded-full overflow-hidden border border-stone-700/80">
                              <div className="flex-1" style={{ background: arena.palette.grassA }} />
                              <div className="flex-1" style={{ background: arena.palette.grassB }} />
                              <div className="flex-1" style={{ background: arena.palette.riverMid }} />
                              <div className="flex-1" style={{ background: arena.palette.bridgeTop }} />
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectArena(arena.id)}
                            className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                              selected
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                                : unlocked
                                  ? 'bg-stone-100 hover:bg-white text-stone-950'
                                  : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            {selected ? 'Selected Arena' : unlocked ? 'Select Arena' : `Requires ${arena.trophiesRequired} Trophies`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SHOP / CHESTS TAB */}
              {menuTab === 'shop' && (
                <div className="space-y-6">
                  {/* Collection summary header */}
                  <div className="rounded-2xl border border-stone-800 bg-gradient-to-r from-stone-900 via-stone-900 to-amber-950/20 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-400" aria-hidden="true" />
                        <h2 className="font-display text-lg font-bold text-white">Kartensammlung & Truhen</h2>
                      </div>
                      <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                        {progress.unlockedCards.length} / {CROWN_CLASH_CARDS.length} Freigeschaltet
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-300"
                        style={{ width: `${(progress.unlockedCards.length / CROWN_CLASH_CARDS.length) * 100}%` }}
                      />
                    </div>
                    <p className="text-xs text-stone-400">
                      {lockedCards.length > 0
                        ? `Du startest mit deinem 8-Karten-Starterdeck. Noch ${lockedCards.length} Karten warten in Truhen auf dich!`
                        : 'Glückwunsch! Du besitzt alle 20 Karten. Truhen schenken dir weiterhin Gold und Stufen-Upgrades!'}
                    </p>
                  </div>

                  {/* Section 1: Earned Battle Chests */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-white">Verdiente Kampftruhen</h3>
                      <span className="text-xs text-stone-400">
                        {totalChests} {totalChests === 1 ? 'Truhe bereit' : 'Truhen bereit'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {(
                        [
                          {
                            kind: 'wooden',
                            title: 'Holz-Truhe',
                            desc: '55–85 Gold + 42% Chance auf neue Karte',
                            count: progress.chests.wooden,
                            tint: 'from-amber-900/60 to-stone-900',
                          },
                          {
                            kind: 'silver',
                            title: 'Silber-Truhe',
                            desc: '110–160 Gold + 72% Chance auf neue Karte',
                            count: progress.chests.silver,
                            tint: 'from-slate-700/60 to-stone-900',
                          },
                          {
                            kind: 'golden',
                            title: 'Gold-Truhe',
                            desc: '220–310 Gold + 100% GARANTIERTE neue Karte!',
                            count: progress.chests.golden,
                            tint: 'from-yellow-700/50 to-stone-900',
                          },
                        ] as const
                      ).map((chest) => (
                        <div
                          key={chest.kind}
                          className={`rounded-2xl border border-stone-800 bg-gradient-to-br ${chest.tint} p-5 flex flex-col justify-between gap-4`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <Gift className="w-6 h-6 text-amber-300" aria-hidden="true" />
                              <span className="font-mono text-sm font-bold text-white tabular-nums">
                                ×{chest.count}
                              </span>
                            </div>
                            <h4 className="font-display text-lg font-bold text-white">{chest.title}</h4>
                            <p className="text-xs text-stone-300">{chest.desc}</p>
                          </div>
                          <button
                            type="button"
                            disabled={chest.count <= 0}
                            onClick={() => handleOpenChest(chest.kind)}
                            className={`rounded-xl px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                              chest.count > 0
                                ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 shadow-md'
                                : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            {chest.count > 0 ? 'Truhe öffnen' : 'In Kämpfen verdienen'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 2: Buy & Draw with Gold */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-base font-bold text-white">Gold-Truhenshop</h3>
                        <p className="text-xs text-stone-400">
                          Kaufe Truhen mit Gold, um sofort neue Karten für dein Deck zu ziehen!
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-amber-300">
                        {progress.gold}g verfügbar
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Buy Silver */}
                      <div className="rounded-2xl border border-stone-800 bg-gradient-to-br from-slate-800/70 via-stone-900 to-stone-900 p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Gift className="w-6 h-6 text-slate-300" aria-hidden="true" />
                            <span className="text-xs font-bold text-amber-300 font-mono">
                              {CROWN_CLASH_CHEST_BUY_COST.silver} Gold
                            </span>
                          </div>
                          <h4 className="font-display text-lg font-bold text-white">Silber-Truhe kaufen</h4>
                          <p className="text-xs text-stone-300">
                            Zieht eine Karte mit 72% Chance auf eine noch gesperrte neue Karte + 60–100 Gold zurück.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={progress.gold < CROWN_CLASH_CHEST_BUY_COST.silver}
                          onClick={() => handleBuyChest('silver')}
                          className={`rounded-xl px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                            progress.gold >= CROWN_CLASH_CHEST_BUY_COST.silver
                              ? 'bg-slate-200 hover:bg-white text-stone-950 shadow'
                              : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {progress.gold >= CROWN_CLASH_CHEST_BUY_COST.silver
                            ? `Für ${CROWN_CLASH_CHEST_BUY_COST.silver}g ziehen`
                            : `Braucht ${CROWN_CLASH_CHEST_BUY_COST.silver}g`}
                        </button>
                      </div>

                      {/* Buy Golden */}
                      <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-900/40 via-stone-900 to-stone-900 p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Sparkles className="w-6 h-6 text-yellow-300" aria-hidden="true" />
                            <span className="text-xs font-bold text-amber-300 font-mono">
                              {CROWN_CLASH_CHEST_BUY_COST.golden} Gold
                            </span>
                          </div>
                          <h4 className="font-display text-lg font-bold text-white">Königs-Goldtruhe</h4>
                          <p className="text-xs text-amber-200/90 font-medium">
                            100% GARANTIERT eine neue Karte (solange Karten fehlen) + Stufen-Upgrade & 120–200 Gold!
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={progress.gold < CROWN_CLASH_CHEST_BUY_COST.golden}
                          onClick={() => handleBuyChest('golden')}
                          className={`rounded-xl px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                            progress.gold >= CROWN_CLASH_CHEST_BUY_COST.golden
                              ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold shadow'
                              : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {progress.gold >= CROWN_CLASH_CHEST_BUY_COST.golden
                            ? `Für ${CROWN_CLASH_CHEST_BUY_COST.golden}g ziehen`
                            : `Braucht ${CROWN_CLASH_CHEST_BUY_COST.golden}g`}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Menu Navigation */}
            <nav className="shrink-0 grid grid-cols-4 border-t border-stone-800 bg-stone-900/95">
              {(
                [
                  { id: 'battle', label: 'Battle', icon: Swords },
                  { id: 'deck', label: 'Deck', icon: Layers },
                  { id: 'arenas', label: 'Arenas', icon: Shield },
                  { id: 'shop', label: totalChests > 0 ? `Chests (${totalChests})` : 'Chests', icon: Gift },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = menuTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMenuTab(id)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-amber-300 bg-amber-500/10'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* PAUSE OVERLAY */}
        {hud.phase === 'paused' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/75 p-4">
            <div className="w-full max-w-xs rounded-2xl border border-stone-700 bg-stone-900 p-6 space-y-4 text-center">
              <h2 className="font-display text-xl font-bold text-white">Paused</h2>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.setPaused(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-sm font-bold text-stone-950"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartBattle}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  className="rounded-xl border border-stone-700 bg-stone-950 hover:bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-300"
                >
                  Leave Match
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RESULT OVERLAY */}
        {hud.phase === 'result' && lastResult && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/80 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-900 p-6 space-y-5 text-center">
              <div className="space-y-1">
                <p className="text-xs font-medium text-stone-400">vs {lastResult.enemyName}</p>
                <h2
                  className={`font-display text-3xl font-bold ${
                    lastResult.outcome === 'win'
                      ? 'text-amber-300'
                      : lastResult.outcome === 'draw'
                        ? 'text-stone-200'
                        : 'text-rose-400'
                  }`}
                >
                  {lastResult.outcome === 'win'
                    ? 'Victory'
                    : lastResult.outcome === 'draw'
                      ? 'Draw'
                      : 'Defeat'}
                </h2>
              </div>

              <div className="flex items-center justify-center gap-5 py-2 border-y border-stone-800 font-mono tabular-nums">
                <div className="text-center">
                  <div className="text-[11px] text-stone-400">Crowns</div>
                  <div className="text-xl font-bold text-amber-300">
                    {lastResult.playerCrowns} – {lastResult.enemyCrowns}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[11px] text-stone-400">Trophies</div>
                  <div
                    className={`text-xl font-bold ${
                      lastResult.trophyDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {lastResult.trophyDelta >= 0 ? '+' : ''}
                    {lastResult.trophyDelta}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[11px] text-stone-400">Gold</div>
                  <div className="text-xl font-bold text-yellow-300">+{lastResult.goldEarned}</div>
                </div>
              </div>

              {lastResult.chestEarned !== 'none' && (
                <p className="text-xs font-semibold text-amber-300">
                  Earned 1 {lastResult.chestEarned.charAt(0).toUpperCase() + lastResult.chestEarned.slice(1)} Chest
                </p>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  className="flex-1 rounded-xl border border-stone-700 bg-stone-800 hover:bg-stone-700 px-4 py-2.5 text-sm font-semibold text-stone-100 whitespace-nowrap"
                >
                  Menu
                </button>
                <button
                  type="button"
                  onClick={handleStartBattle}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-sm font-bold text-stone-950 whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Play Again</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Battle Card Tray (bottom bar during active battle/paused) */}
      {(hud.phase === 'battle' || hud.phase === 'paused') && (
        <footer className="shrink-0 border-t border-stone-800 bg-stone-900/95 px-2 sm:px-4 py-2 sm:py-2.5">
          <div className="max-w-xl mx-auto space-y-2">
            {/* Cards row + Next preview */}
            <div className="flex items-stretch gap-2">
              <div className="flex-1 grid grid-cols-4 gap-1.5 sm:gap-2.5">
                {hud.hand.map((cardId, idx) => {
                  const card = CROWN_CLASH_CARD_MAP.get(cardId);
                  if (!card) return null;
                  const affordable = hud.playerElixir >= card.cost;
                  const selected = hud.selectedHandIndex === idx;
                  const lvl = progress.cardLevels[cardId] ?? 1;
                  return (
                    <button
                      key={`${cardId}_${idx}`}
                      type="button"
                      data-touch-control="true"
                      onPointerDown={(e) => handleCardPointerDown(idx, e)}
                      style={{ background: card.cardBg }}
                      className={`relative flex flex-col items-center justify-between rounded-xl border-2 px-1 py-1.5 sm:py-2 transition-transform touch-none ${
                        selected
                          ? 'border-amber-400 -translate-y-1.5 shadow-lg shadow-amber-500/20'
                          : affordable
                            ? 'border-stone-600/90 hover:border-amber-300/80'
                            : 'border-stone-800 opacity-50 grayscale-[35%]'
                      }`}
                    >
                      <span className="absolute -top-2 -left-1.5 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-fuchsia-600 border border-fuchsia-200/80 text-[11px] sm:text-xs font-extrabold text-white flex items-center justify-center font-mono tabular-nums">
                        {card.cost}
                      </span>
                      <span className="hidden sm:block absolute top-1 right-1.5 text-[9px] font-mono text-white/50">
                        {idx + 1}
                      </span>
                      <div className="w-10 h-10 sm:w-12 sm:h-12 pointer-events-none">
                        <CrownClashCardArt cardId={cardId} />
                      </div>
                      <span className="text-[10px] sm:text-[11px] font-bold text-white truncate max-w-full leading-tight">
                        {card.shortName}
                      </span>
                      <span className="text-[9px] font-mono text-amber-200/80 leading-none">
                        Lv {lvl}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Next card mini preview */}
              <div className="shrink-0 w-12 sm:w-14 flex flex-col items-center justify-center rounded-xl border border-stone-800 bg-stone-950/90 px-1 py-1">
                <span className="text-[9px] font-semibold text-stone-400">Next</span>
                <div className="w-8 h-8 sm:w-9 sm:h-9">
                  <CrownClashCardArt cardId={hud.nextCard} />
                </div>
                <span className="text-[9px] font-mono text-fuchsia-300">
                  {CROWN_CLASH_CARD_MAP.get(hud.nextCard)?.cost ?? 3}
                </span>
              </div>
            </div>

            {/* Elixir bar */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 text-fuchsia-300 font-mono font-extrabold text-xs sm:text-sm tabular-nums w-9 shrink-0">
                <Zap className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                {Math.floor(hud.playerElixir)}
              </div>
              <div className="relative flex-1 h-3.5 rounded-full bg-stone-950 border border-stone-700 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.isDoubleElixir
                      ? 'bg-gradient-to-r from-fuchsia-600 via-pink-500 to-amber-400'
                      : 'bg-gradient-to-r from-purple-700 via-fuchsia-600 to-fuchsia-400'
                  }`}
                  style={{ width: `${Math.min(100, (hud.playerElixir / hud.maxElixir) * 100)}%` }}
                />
                {/* 1-elixir segment ticks */}
                <div className="absolute inset-0 grid grid-cols-10 pointer-events-none">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <div key={i} className="border-r border-stone-950/60 last:border-r-0" />
                  ))}
                </div>
              </div>
              <span className="text-[10px] font-mono text-stone-400 tabular-nums w-8 text-right shrink-0">
                /{hud.maxElixir}
              </span>
            </div>
          </div>
        </footer>
      )}

      {/* CHEST OPENING REWARD MODAL */}
      {chestModalReward && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm rounded-3xl border border-amber-500/50 bg-gradient-to-b from-stone-900 via-stone-900 to-stone-950 p-6 shadow-2xl text-center space-y-4">
            <div className="space-y-1">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/40 mx-auto">
                {chestModalReward.reward.isNewUnlock ? (
                  <Sparkles className="w-6 h-6 animate-pulse" aria-hidden="true" />
                ) : (
                  <Gift className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                {chestModalReward.reward.isNewUnlock ? '🎉 NEUE KARTE GEZOGEN!' : 'Truhe geöffnet!'}
              </h3>
              <p className="text-xs text-stone-300">
                {chestModalReward.reward.isNewUnlock
                  ? 'Neue Karte für deine Sammlung freigeschaltet!'
                  : 'Kartenbelohnung & Gold eingesammelt.'}
              </p>
            </div>

            {/* Drawn Card Showcase */}
            {(() => {
              const card = CROWN_CLASH_CARD_MAP.get(chestModalReward.reward.bonusCardId);
              if (!card) return null;
              return (
                <div className="flex flex-col items-center gap-2.5 p-4 rounded-2xl bg-stone-950/80 border border-amber-500/30">
                  <div
                    style={{ background: card.cardBg }}
                    className="relative w-24 h-24 rounded-2xl border-2 border-amber-400 p-2 shadow-lg"
                  >
                    <span className="absolute -top-2 -left-2 w-7 h-7 rounded-full bg-fuchsia-600 text-xs font-bold text-white flex items-center justify-center font-mono shadow-md">
                      {card.cost}
                    </span>
                    <CrownClashCardArt cardId={card.id} />
                  </div>
                  <div>
                    <h4 className="font-display text-lg font-bold text-white">{card.name}</h4>
                    <p className="text-xs text-amber-300 font-semibold">{card.role} · {card.rarity}</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">{card.description}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-1 text-xs">
                    <span className="rounded-lg bg-stone-800 px-2.5 py-1 text-stone-200 font-semibold">
                      Stufe {chestModalReward.reward.newLevel}
                    </span>
                    {chestModalReward.reward.isNewUnlock && (
                      <span className="rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 font-bold uppercase tracking-wider text-[10px]">
                        Neu Freigeschaltet
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Gold Reward */}
            <div className="inline-flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-1.5 text-xs font-bold text-amber-300">
              <span>+{chestModalReward.reward.goldReward} Gold</span>
            </div>

            <button
              type="button"
              onClick={() => setChestModalReward(null)}
              className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold py-2.5 text-sm transition-colors shadow-lg cursor-pointer"
            >
              Einsammeln & Weiter
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
