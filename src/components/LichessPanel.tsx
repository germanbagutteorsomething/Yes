import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Flag,
  Globe,
  Handshake,
  HelpCircle,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  LICHESS_CREATE_TOKEN_URL,
  LICHESS_SIGNUP_URL,
  type StoredLichessAuth,
} from '../engine/lichessService';
import {
  LICHESS_CHALLENGE_PRESETS,
  LICHESS_POPULAR_BOTS,
  LICHESS_PUBLIC_SEEK_PRESETS,
  type LichessChallenge,
  type LichessGameState,
  type LichessNowPlayingGame,
} from '../types/lichess';

interface LichessPanelProps {
  auth: StoredLichessAuth | null;
  authBusy: boolean;
  errorMsg: string | null;
  canPkceLogin: boolean;
  onClearError: () => void;
  onStartPkceLogin: () => Promise<void>;
  onConnectToken: (token: string) => Promise<void>;
  onDisconnect: () => Promise<void>;
  onRefreshLobby: () => Promise<void>;

  activeGame: LichessGameState | null;
  ongoingGames: LichessNowPlayingGame[];
  challenges: LichessChallenge[];
  isSeeking: boolean;
  seekWaitSec: number;
  busy: boolean;
  myColor: 'w' | 'b' | null;

  onStartSeek: (params: {
    rated: boolean;
    timeMin: number;
    incrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => void;
  onCancelSeek: () => void;
  onChallengeUser: (params: {
    username: string;
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<void>;
  onChallengeAi: (params: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }) => Promise<void>;
  onAcceptChallenge: (challengeId: string) => Promise<void>;
  onDeclineChallenge: (challengeId: string) => Promise<void>;
  onCancelChallenge: (challengeId: string) => Promise<void>;
  onOpenGame: (gameId: string) => void;
  onLeaveActiveGame: () => void;
  onAcceptDraw: () => Promise<void>;
  onDeclineDraw: () => Promise<void>;
  onClaimVictory: () => Promise<void>;
  compactInSidebar?: boolean;
}

type LobbyTab = 'seek' | 'bots' | 'friend';

export const LichessPanel: React.FC<LichessPanelProps> = ({
  auth,
  authBusy,
  errorMsg,
  canPkceLogin,
  onClearError,
  onStartPkceLogin,
  onConnectToken,
  onDisconnect,
  onRefreshLobby,
  activeGame,
  ongoingGames,
  challenges,
  isSeeking,
  seekWaitSec,
  busy,
  myColor,
  onStartSeek,
  onCancelSeek,
  onChallengeUser,
  onChallengeAi,
  onAcceptChallenge,
  onDeclineChallenge,
  onCancelChallenge,
  onOpenGame,
  onLeaveActiveGame,
  onAcceptDraw,
  onDeclineDraw,
  onClaimVictory,
  compactInSidebar = false,
}) => {
  const [tokenInput, setTokenInput] = useState<string>('');
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [guideLang, setGuideLang] = useState<'en' | 'de'>(() => {
    if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de')) {
      return 'de';
    }
    return 'en';
  });
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('seek');

  // Shared matchmaking controls
  const [seekPresetId, setSeekPresetId] = useState<string>('10+5');
  const [challengePresetId, setChallengePresetId] = useState<string>('5+3');
  const [rated, setRated] = useState<boolean>(true);
  const [color, setColor] = useState<'random' | 'white' | 'black'>('random');

  // Bots / AI & Friend state
  const [aiLevel, setAiLevel] = useState<number>(3);
  const [friendUsername, setFriendUsername] = useState<string>('');

  const selectedSeekPreset =
    LICHESS_PUBLIC_SEEK_PRESETS.find((p) => p.id === seekPresetId) ??
    LICHESS_PUBLIC_SEEK_PRESETS[1];
  const selectedChallengePreset =
    LICHESS_CHALLENGE_PRESETS.find((p) => p.id === challengePresetId) ??
    LICHESS_CHALLENGE_PRESETS[2];

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim() || authBusy) return;
    await onConnectToken(tokenInput);
    setTokenInput('');
  };

  const incomingChallenges = challenges.filter((c) => c.direction !== 'out');
  const outgoingChallenges = challenges.filter((c) => c.direction === 'out');

  const opponentOfferedDraw = Boolean(
    activeGame &&
      activeGame.status === 'started' &&
      myColor &&
      ((myColor === 'w' && activeGame.bdraw) || (myColor === 'b' && activeGame.wdraw))
  );

  const isGameActive = Boolean(
    activeGame && (activeGame.status === 'started' || activeGame.status === 'created')
  );

  const ratingBadges = auth
    ? [
        { label: 'Bullet', val: auth.account.perfs?.bullet?.rating },
        { label: 'Blitz', val: auth.account.perfs?.blitz?.rating },
        { label: 'Rapid', val: auth.account.perfs?.rapid?.rating },
      ].filter((r) => typeof r.val === 'number')
    : [];

  return (
    <div className="space-y-3.5">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-xl border border-red-300 dark:border-red-900 bg-red-50/90 dark:bg-red-950/50 px-3 py-2.5 text-xs text-red-800 dark:text-red-200"
        >
          <span className="leading-relaxed">{errorMsg}</span>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Dismiss Lichess notice"
            className="shrink-0 p-0.5 text-red-600 dark:text-red-300 hover:opacity-75"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {!auth ? (
        <div className="space-y-3.5">
          {/* Login Card */}
          <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/75 dark:bg-stone-900/55 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-stone-900 dark:text-stone-100">
                  <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    {guideLang === 'de' ? 'Lichess-Konto verbinden' : 'Connect Your Lichess Account'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                  {guideLang === 'de'
                    ? 'Spiele echte gewertete oder ungewertete Partien auf Lichess-Servern direkt über das SquareEight-Brett.'
                    : "Play real rated or casual games on Lichess servers directly from SquareEight's board."}
                </p>
              </div>
              <div
                role="group"
                aria-label="Guide language"
                className="inline-flex shrink-0 rounded-lg bg-stone-200/80 dark:bg-stone-800 p-0.5 text-[10px] font-bold"
              >
                <button
                  type="button"
                  onClick={() => setGuideLang('en')}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    guideLang === 'en'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setGuideLang('de')}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    guideLang === 'de'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  DE
                </button>
              </div>
            </div>

            {canPkceLogin && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onStartPkceLogin()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {guideLang === 'de'
                    ? 'Mit Lichess anmelden (1-Klick)'
                    : 'Sign in with Lichess (1-Click)'}
                </span>
              </button>
            )}

            <div className="space-y-2 pt-1 border-t border-stone-200/70 dark:border-stone-800">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-stone-700 dark:text-stone-300">
                  {guideLang === 'de'
                    ? canPkceLogin
                      ? 'Oder persönlichen API-Token einfügen'
                      : 'Über persönlichen API-Token verbinden'
                    : canPkceLogin
                      ? 'Or paste a Personal API Token'
                      : 'Connect via Personal API Token'}
                </span>
                <a
                  href={LICHESS_CREATE_TOKEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  <span>
                    {guideLang === 'de' ? 'Token auf Lichess holen' : 'Get Token on Lichess'}
                  </span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>

              <form onSubmit={(e) => void handleTokenSubmit(e)} className="flex gap-1.5">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={
                    guideLang === 'de' ? 'lip_... Token hier einfügen' : 'Paste lip_... token here'
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 font-mono text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  disabled={authBusy || !tokenInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap"
                >
                  {authBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{guideLang === 'de' ? 'Verbinden' : 'Connect'}</span>
                </button>
              </form>
              {!canPkceLogin && (
                <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                  {guideLang === 'de'
                    ? 'Die Token-Anmeldung funktioniert in eingebetteten Vorschauen, mobilen Apps und jedem Browser direkt auf dieser Seite.'
                    : 'Token sign-in works inside embedded previews, mobile apps, and every web browser without leaving the page.'}
                </p>
              )}
            </div>
          </div>

          {/* Beginner 3-Step Setup Instructions (EN / DE) */}
          <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-stone-50 dark:hover:bg-stone-800/60 transition-colors">
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="flex flex-1 min-w-0 items-center justify-between gap-2 text-left text-xs font-semibold text-stone-900 dark:text-stone-100"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <HelpCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {guideLang === 'de'
                      ? 'Neu bei Lichess? Anleitung in 3 Schritten (~1 Min.)'
                      : 'New to Lichess? 3-Step Setup Guide (~1 min)'}
                  </span>
                </span>
                {showGuide ? (
                  <ChevronUp className="w-4 h-4 text-stone-400 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-stone-400 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>

            {showGuide && (
              <div className="border-t border-stone-200/80 dark:border-stone-800 px-4 py-3.5 space-y-3 text-xs text-stone-600 dark:text-stone-300">
                {guideLang === 'de' ? (
                  <div className="space-y-2.5">
                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        1
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          Kostenloses Lichess-Konto erstellen (ohne Werbung)
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Falls du noch kein Lichess-Konto hast, registriere dich zuerst kostenlos auf Lichess.org:
                        </p>
                        <a
                          href={LICHESS_SIGNUP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                        >
                          <span>Lichess.org Registrierung öffnen</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        2
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          {canPkceLogin
                            ? 'Mit 1 Klick anmelden ODER API-Token erstellen'
                            : 'Vorkonfigurierten API-Token erstellen'}
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Klicke oben auf{' '}
                          <a
                            href={LICHESS_CREATE_TOKEN_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-emerald-700 dark:text-emerald-400 underline"
                          >
                            Token auf Lichess holen
                          </a>
                          . Die 3 benötigten Häkchen (<strong>board:play</strong>,{' '}
                          <strong>challenge:read</strong>, <strong>challenge:write</strong>) sind dort schon automatisch gesetzt. Scrolle ganz nach unten, klicke auf{' '}
                          <strong>Absenden / Submit</strong> und kopiere den angezeigten{' '}
                          <code className="font-mono">lip_...</code>-Code.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        3
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          Einfügen &amp; echte Partien spielen
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Füge den Code oben ins Eingabefeld ein und klicke auf <strong>Verbinden</strong>. Dein Token bleibt lokal auf deinem Gerät, sodass nur du Züge für dein Konto senden kannst.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        1
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          Create a free Lichess account (no ads)
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          If you don&apos;t have a Lichess account yet, sign up free on Lichess.org first:
                        </p>
                        <a
                          href={LICHESS_SIGNUP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                        >
                          <span>Open Lichess.org Sign Up</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        2
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          {canPkceLogin
                            ? 'Log in with 1 click OR generate an API token'
                            : 'Generate your pre-configured API token'}
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Click{' '}
                          <a
                            href={LICHESS_CREATE_TOKEN_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-emerald-700 dark:text-emerald-400 underline"
                          >
                            Get Token on Lichess
                          </a>{' '}
                          above. It automatically checks the 3 needed boxes (<strong>board:play</strong>,{' '}
                          <strong>challenge:read</strong>, <strong>challenge:write</strong>). Scroll down, click{' '}
                          <strong>Submit</strong>, and copy the <code className="font-mono">lip_...</code> code.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        3
                      </span>
                      <div className="space-y-1">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          Paste &amp; play real games
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Paste the code into the box above and press <strong>Connect</strong>. Your token stays privately on your device so only you can authorize moves on your account.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <span className="leading-relaxed">
                    {guideLang === 'de' ? (
                      <>
                        <strong>Fair-Play-Schutz:</strong> Eval-Balken, Zug-Tipps, Zurücknehmen, Live Coach und Plan Line sind während einer laufenden Lichess-Partie gesperrt, damit dein Konto zu 100 % den Lichess-Regeln entspricht.
                      </>
                    ) : (
                      <>
                        <strong>Fair-Play Protection:</strong> Engine Eval Bar, Hints, Undo, Live Coach, and Plan Line are disabled while any live Lichess game is active so your account stays 100% compliant with Lichess rules.
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Connected Account Summary */}
          <div className="rounded-xl border border-emerald-700/25 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/25 px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <a
                  href={auth.account.url || `https://lichess.org/@/${auth.account.username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-stone-900 dark:text-stone-100 hover:underline truncate"
                >
                  {auth.account.title ? `${auth.account.title} ` : ''}
                  {auth.account.username}
                </a>
                <span className="rounded bg-stone-200/80 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-700 dark:text-stone-300">
                  Lichess
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void onRefreshLobby()}
                  disabled={busy}
                  title="Refresh ongoing games and challenges"
                  aria-label="Refresh Lichess games"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-40 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void onDisconnect()}
                  title="Disconnect Lichess account"
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>

            {ratingBadges.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                {ratingBadges.map((b) => (
                  <span
                    key={b.label}
                    className="rounded-md border border-stone-200/80 dark:border-stone-700/80 bg-white/80 dark:bg-stone-900/70 px-2 py-0.5 text-stone-700 dark:text-stone-300"
                  >
                    {b.label} <strong className="text-stone-900 dark:text-stone-100">{b.val}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Active Game Card & Alerts */}
          {activeGame && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-stone-900 dark:text-stone-100 truncate">
                    {activeGame.white.name} vs {activeGame.black.name}
                  </div>
                  <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    {activeGame.rated ? 'Rated' : 'Casual'} · {activeGame.speed} · {activeGame.variantName}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={activeGame.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-stone-100 dark:hover:bg-stone-700 whitespace-nowrap"
                  >
                    <span>Lichess.org</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                  {!compactInSidebar && (
                    <button
                      type="button"
                      onClick={() => onOpenGame(activeGame.gameId)}
                      className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      Open Board
                    </button>
                  )}
                  {compactInSidebar && (
                    <button
                      type="button"
                      onClick={onLeaveActiveGame}
                      title="Return to Lichess Lobby"
                      className="rounded-lg border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                    >
                      Lobby
                    </button>
                  )}
                </div>
              </div>

              {activeGame.variantKey !== 'standard' && (
                <div className="rounded-lg border border-amber-400/70 bg-amber-50/80 dark:bg-amber-950/35 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Variant ({activeGame.variantName}) works best on Lichess.org</span>
                  </div>
                  <p className="leading-snug">
                    SquareEight&apos;s Lichess Board Bridge is calibrated for Standard chess rules. Open this game on Lichess.org to avoid any rule mismatch.
                  </p>
                </div>
              )}

              {opponentOfferedDraw && (
                <div className="rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 p-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                    <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Opponent offered a draw</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onAcceptDraw()}
                      className="rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeclineDraw()}
                      className="rounded-md border border-sky-300 dark:border-sky-700 px-2 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100/70 dark:hover:bg-sky-900/40"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {isGameActive && activeGame.opponentGone && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-900 dark:text-amber-200">
                    {typeof activeGame.claimWinInSeconds === 'number' && activeGame.claimWinInSeconds > 0
                      ? `Opponent disconnected · Claim win in ${activeGame.claimWinInSeconds}s`
                      : 'Opponent disconnected — you can claim victory'}
                  </span>
                  {(!activeGame.claimWinInSeconds || activeGame.claimWinInSeconds <= 0) && (
                    <button
                      type="button"
                      onClick={() => void onClaimVictory()}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 shrink-0"
                    >
                      <Flag className="w-3 h-3" aria-hidden="true" />
                      <span>Claim Win</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Ongoing Lichess Games List */}
          {ongoingGames.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/45 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                <span>Active Lichess Games ({ongoingGames.length})</span>
                <span className="font-mono text-stone-400">Live Sync</span>
              </div>
              <div className="space-y-1.5">
                {ongoingGames.map((g) => {
                  const isCurrent = activeGame?.gameId === g.gameId;
                  return (
                    <div
                      key={g.gameId}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                        isCurrent
                          ? 'border-emerald-600/60 bg-emerald-50/60 dark:bg-emerald-950/35'
                          : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                          vs {g.opponent.username}
                          {typeof g.opponent.rating === 'number' ? ` (${g.opponent.rating})` : ''}
                        </div>
                        <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                          {g.color === 'white' ? 'White' : 'Black'} · {g.speed} ·{' '}
                          {g.isMyTurn ? (
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              Your turn
                            </span>
                          ) : (
                            'Opponent turn'
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenGame(g.gameId)}
                        className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        {isCurrent ? 'On Board' : 'Open'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Incoming & Outgoing Challenges */}
          {(incomingChallenges.length > 0 || outgoingChallenges.length > 0) && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/45 p-3 space-y-2">
              <div className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                Challenges ({incomingChallenges.length + outgoingChallenges.length})
              </div>
              <div className="space-y-1.5">
                {incomingChallenges.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-stone-900 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {c.challenger.name}
                        {typeof c.challenger.rating === 'number' ? ` (${c.challenger.rating})` : ''}
                      </div>
                      <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                        {c.timeControl.show || c.speed} · {c.rated ? 'Rated' : 'Casual'} · {c.variant.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onAcceptChallenge(c.id)}
                        className="rounded-md bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onDeclineChallenge(c.id)}
                        className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}

                {outgoingChallenges.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                        Waiting for {c.destUser?.name || 'Opponent'}
                      </div>
                      <div className="font-mono text-[10px] text-stone-500 dark:text-stone-400">
                        {c.timeControl.show || c.speed} · {c.rated ? 'Rated' : 'Casual'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onCancelChallenge(c.id)}
                      className="rounded-md border border-stone-200 dark:border-stone-700 px-2 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lobby / New Match Creator (hidden while actively playing in sidebar unless user opens Lobby) */}
          {!compactInSidebar && (
            <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/45 p-3.5 space-y-3">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-stone-200/70 dark:bg-stone-900 p-1">
                {(
                  [
                    { id: 'seek', label: 'Quick Match', icon: <Swords className="w-3.5 h-3.5" aria-hidden="true" /> },
                    { id: 'bots', label: 'Bots & AI', icon: <Bot className="w-3.5 h-3.5" aria-hidden="true" /> },
                    { id: 'friend', label: 'Challenge', icon: <Users className="w-3.5 h-3.5" aria-hidden="true" /> },
                  ] as { id: LobbyTab; label: string; icon: React.ReactNode }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLobbyTab(t.id)}
                    className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      lobbyTab === t.id
                        ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              {/* Shared Rated + Side Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-stone-200/70 dark:bg-stone-900 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setRated(true)}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      rated
                        ? 'bg-white dark:bg-stone-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Rated
                  </button>
                  <button
                    type="button"
                    onClick={() => setRated(false)}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      !rated
                        ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Casual
                  </button>
                </div>

                <div className="inline-flex rounded-lg bg-stone-200/70 dark:bg-stone-900 p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: 'white', label: 'White' },
                      { id: 'random', label: 'Random' },
                      { id: 'black', label: 'Black' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      className={`rounded-md px-2 py-1 transition-colors ${
                        color === c.id
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {lobbyTab === 'seek' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-5 gap-1.5">
                    {LICHESS_PUBLIC_SEEK_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isSeeking}
                        onClick={() => setSeekPresetId(preset.id)}
                        className={`rounded-lg border px-2 py-2 text-center transition-colors disabled:opacity-60 ${
                          seekPresetId === preset.id
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200'
                            : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <div className="font-mono text-xs font-bold">{preset.label}</div>
                        <div className="text-[10px] opacity-75">{preset.speedLabel}</div>
                      </button>
                    ))}
                  </div>

                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                    Lichess Board API public pools support Rapid &amp; Classical clocks. Want 3+2 or 5+0 Blitz? Use <strong>Bots &amp; AI</strong> or <strong>Challenge</strong>!
                  </p>

                  {isSeeking ? (
                    <button
                      type="button"
                      onClick={onCancelSeek}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors whitespace-nowrap"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Searching Lichess Pool ({seekWaitSec}s) · Cancel</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onStartSeek({
                          rated,
                          timeMin: selectedSeekPreset.timeMin,
                          incrementSec: selectedSeekPreset.incrementSec,
                          color,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Find {rated ? 'Rated' : 'Casual'} {selectedSeekPreset.label} Match
                      </span>
                    </button>
                  )}
                </div>
              )}

              {lobbyTab === 'bots' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>Blitz / Rapid Clock</span>
                      </span>
                      <span className="font-mono">
                        {selectedChallengePreset.label} ({selectedChallengePreset.speedLabel})
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {LICHESS_CHALLENGE_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setChallengePresetId(p.id)}
                          className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition-colors ${
                            challengePresetId === p.id
                              ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200'
                              : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Maia Neural Bots */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                      Popular Lichess Bots (Human-Style Neural Play)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {LICHESS_POPULAR_BOTS.map((bot) => (
                        <button
                          key={bot.username}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onChallengeUser({
                              username: bot.username,
                              rated,
                              clockLimitSec: selectedChallengePreset.timeSec,
                              clockIncrementSec: selectedChallengePreset.incrementSec,
                              color,
                            })
                          }
                          className="flex flex-col items-start rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-left hover:border-emerald-600/60 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 disabled:opacity-50 transition-colors"
                        >
                          <div className="flex w-full items-center justify-between gap-1 text-xs font-bold text-stone-900 dark:text-stone-100">
                            <span>{bot.label}</span>
                            <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                              {bot.eloLabel}
                            </span>
                          </div>
                          <span className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                            {bot.note}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lichess Official Stockfish AI */}
                  <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
                        <Cpu className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        <span>Lichess Cloud AI (Casual · Instant)</span>
                      </span>
                      <span className="font-mono text-stone-500 dark:text-stone-400">
                        Level {aiLevel}
                      </span>
                    </div>
                    <div className="grid grid-cols-8 gap-1">
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setAiLevel(lvl)}
                          className={`rounded-md border py-1 font-mono text-xs font-bold transition-colors ${
                            aiLevel === lvl
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onChallengeAi({
                          level: aiLevel,
                          clockLimitSec: selectedChallengePreset.timeSec,
                          clockIncrementSec: selectedChallengePreset.incrementSec,
                          color,
                        })
                      }
                      className="w-full rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      Play Lichess Stockfish Level {aiLevel} ({selectedChallengePreset.label})
                    </button>
                  </div>
                </div>
              )}

              {lobbyTab === 'friend' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {LICHESS_CHALLENGE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setChallengePresetId(p.id)}
                        className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition-colors ${
                          challengePresetId === p.id
                            ? 'border-emerald-700 dark:border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200'
                            : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!friendUsername.trim() || busy) return;
                      void onChallengeUser({
                        username: friendUsername,
                        rated,
                        clockLimitSec: selectedChallengePreset.timeSec,
                        clockIncrementSec: selectedChallengePreset.incrementSec,
                        color,
                      });
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={friendUsername}
                      onChange={(e) => setFriendUsername(e.target.value)}
                      placeholder="Lichess username (friend or bot)"
                      autoComplete="off"
                      className="min-w-0 flex-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={busy || !friendUsername.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Challenge</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
