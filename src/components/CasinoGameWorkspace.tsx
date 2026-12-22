import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RotateCcw, Spade } from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { recordDailyProgress } from '../utils/arcadeProgress';
import { loadCasinoProgress, saveCasinoProgress } from '../utils/storage';

const CASINO_STORAGE_KEY = 'grand_salon_casino_v3';
const CASINO_HTML_SRC = './assets/aistudio/grand-salon-casino_2_2765cee7.html';

interface RawCasinoState {
  balance?: number;
  day?: number;
  bestDay?: number;
  allTimeBestWin?: number;
  allTimeBestWinGame?: string;
  stats?: {
    rounds?: number;
    net?: number;
    best?: number;
  };
}

interface CasinoGameWorkspaceProps {
  onBackToHub: () => void;
  onScoreRecorded?: () => void;
}

export const CasinoGameWorkspace: React.FC<CasinoGameWorkspaceProps> = ({
  onBackToHub,
  onScoreRecorded,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const { containerRef, isFullscreen, toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const [iframeKey, setIframeKey] = useState(0);
  const [stats, setStats] = useState(() => loadCasinoProgress());

  const lastSnapshotRef = useRef<{
    rounds: number;
    bestWin: number;
    bestDay: number;
    balance: number;
  }>({
    rounds: 0,
    bestWin: stats.bestWin,
    bestDay: stats.bestDay,
    balance: stats.currentBalance,
  });

  const syncFromCasinoStorage = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(CASINO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as RawCasinoState;
      if (!parsed || typeof parsed !== 'object') return;

      const curRounds =
        typeof parsed.stats?.rounds === 'number' && Number.isFinite(parsed.stats.rounds)
          ? Math.max(0, Math.floor(parsed.stats.rounds))
          : 0;
      const curBestWin = Math.max(
        typeof parsed.allTimeBestWin === 'number' && Number.isFinite(parsed.allTimeBestWin)
          ? parsed.allTimeBestWin
          : 0,
        typeof parsed.stats?.best === 'number' && Number.isFinite(parsed.stats.best)
          ? parsed.stats.best
          : 0
      );
      const curBestWinGame =
        typeof parsed.allTimeBestWinGame === 'string' ? parsed.allTimeBestWinGame : '';
      const curDay =
        typeof parsed.day === 'number' && Number.isFinite(parsed.day) && parsed.day >= 1
          ? Math.floor(parsed.day)
          : 1;
      const curBestDay = Math.max(
        curDay,
        typeof parsed.bestDay === 'number' && Number.isFinite(parsed.bestDay)
          ? Math.floor(parsed.bestDay)
          : 1
      );
      const curBalance =
        typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) && parsed.balance >= 0
          ? Math.round(parsed.balance * 100) / 100
          : 500;
      const curNetProfit =
        typeof parsed.stats?.net === 'number' && Number.isFinite(parsed.stats.net)
          ? Math.round(parsed.stats.net)
          : 0;
      const curProfit = Math.max(0, curNetProfit, Math.round(curBalance - 500));

      const prevSnap = lastSnapshotRef.current;
      const stored = loadCasinoProgress();

      const roundsDelta =
        curRounds > prevSnap.rounds
          ? curRounds - prevSnap.rounds
          : 0;

      const nextBestProfit = Math.max(stored.bestProfit ?? 0, curProfit);
      const nextBestWin = Math.max(stored.bestWin, curBestWin);
      const nextBestDay = Math.max(stored.bestDay, curBestDay);
      const nextTotalRounds = stored.totalRounds + roundsDelta;

      const hasChanged =
        roundsDelta > 0 ||
        nextBestProfit !== (stored.bestProfit ?? 0) ||
        nextBestWin !== stored.bestWin ||
        nextBestDay !== stored.bestDay ||
        curBalance !== stored.currentBalance ||
        curDay !== stored.currentDay;

      if (!hasChanged) return;

      const nextStored = {
        bestProfit: nextBestProfit,
        bestWin: nextBestWin,
        bestWinGame:
          curBestWin >= stored.bestWin && curBestWinGame ? curBestWinGame : stored.bestWinGame,
        bestDay: nextBestDay,
        currentDay: curDay,
        currentBalance: curBalance,
        totalRounds: nextTotalRounds,
        lastSyncedRounds: curRounds,
        lastSyncedDay: curDay,
      };
      saveCasinoProgress(nextStored);
      setStats(nextStored);

      lastSnapshotRef.current = {
        rounds: curRounds,
        bestWin: curBestWin,
        bestDay: curBestDay,
        balance: curBalance,
      };

      if (roundsDelta > 0) {
        const isNewBestWin = curBestWin > prevSnap.bestWin && curBestWin > 0;
        const isNewBestDay = curBestDay > prevSnap.bestDay;
        const xpGain =
          roundsDelta * 5 + (isNewBestWin ? 15 : 0) + (isNewBestDay ? 25 : 0);
        recordDailyProgress({
          addCasinoRounds: roundsDelta,
          casinoWin: Math.round(curBestWin),
          bonusXp: xpGain,
          bonusReason: isNewBestDay
            ? `Grand Salon · Tag ${curBestDay}`
            : isNewBestWin
              ? 'Grand Salon · Neuer Rekordgewinn'
              : 'Grand Salon Runde',
        });
        onScoreRecorded?.();
      }
    } catch {
      // Ignore malformed storage data
    }
  }, [onScoreRecorded]);

  // Seed baseline snapshot on mount so pre-existing rounds don't re-award XP
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CASINO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RawCasinoState;
        const curRounds =
          typeof parsed.stats?.rounds === 'number' && Number.isFinite(parsed.stats.rounds)
            ? Math.max(0, Math.floor(parsed.stats.rounds))
            : 0;
        const curBestWin = Math.max(
          typeof parsed.allTimeBestWin === 'number' && Number.isFinite(parsed.allTimeBestWin)
            ? parsed.allTimeBestWin
            : 0,
          typeof parsed.stats?.best === 'number' && Number.isFinite(parsed.stats.best)
            ? parsed.stats.best
            : 0
        );
        const curBestDay = Math.max(
          typeof parsed.day === 'number' && Number.isFinite(parsed.day) ? Math.floor(parsed.day) : 1,
          typeof parsed.bestDay === 'number' && Number.isFinite(parsed.bestDay)
            ? Math.floor(parsed.bestDay)
            : 1
        );
        const curBalance =
          typeof parsed.balance === 'number' && Number.isFinite(parsed.balance)
            ? Math.round(parsed.balance * 100) / 100
            : 500;
        lastSnapshotRef.current = {
          rounds: curRounds,
          bestWin: curBestWin,
          bestDay: curBestDay,
          balance: curBalance,
        };
      }
    } catch {
      // Ignore storage failures
    }
    syncFromCasinoStorage();
  }, [syncFromCasinoStorage]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CASINO_STORAGE_KEY) {
        syncFromCasinoStorage();
      }
    };
    window.addEventListener('storage', onStorage);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromCasinoStorage();
      }
    }, 1500);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(interval);
    };
  }, [syncFromCasinoStorage]);

  const handleReload = useCallback(() => {
    syncFromCasinoStorage();
    setIframeKey((k) => k + 1);
  }, [syncFromCasinoStorage]);

  const handleBack = useCallback(() => {
    syncFromCasinoStorage();
    onBackToHub();
  }, [onBackToHub, syncFromCasinoStorage]);

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col bg-[#0b0d0f]'
          : 'flex w-full flex-col overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800/80 bg-[#0b0d0f] shadow-lg'
      }
    >
      {/* Compact SquareEight Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 bg-[#111417] px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">All Games</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <Spade className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            <h1 className="font-display text-sm sm:text-base font-bold tracking-tight text-[#f3efe6] truncate">
              Grand Salon Casino
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-3 pr-2 text-xs font-mono tabular-nums text-stone-400">
            <span>
              Tag <strong className="text-amber-300">{stats.bestDay}</strong>
            </span>
            {(stats.bestProfit ?? 0) > 0 && (
              <span>
                Profit{' '}
                <strong className="text-emerald-400">
                  +{Math.round(stats.bestProfit ?? 0).toLocaleString('de-DE')} €
                </strong>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleReload}
            title="Neu laden"
            aria-label="Grand Salon Casino neu laden"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-stone-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild aktivieren'}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-stone-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Embedded Grand Salon Casino HTML (local asset in public/assets/aistudio) */}
      <iframe
        key={iframeKey}
        ref={iframeRef}
        src={CASINO_HTML_SRC}
        title="Grand Salon — Casino-Simulator"
        allow="autoplay; fullscreen"
        className={
          isFullscreen
            ? 'w-full flex-1 border-0 bg-[#0b0d0f]'
            : 'w-full h-[calc(100dvh-11rem)] min-h-[640px] border-0 bg-[#0b0d0f]'
        }
      />
    </div>
  );
};
