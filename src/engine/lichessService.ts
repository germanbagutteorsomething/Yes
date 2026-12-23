import type {
  LichessAccount,
  LichessChallenge,
  LichessChatMessage,
  LichessGameState,
  LichessGameStatus,
  LichessNowPlayingGame,
} from '../types/lichess';
import { isNativeApp } from '../utils/appUrl';

const LICHESS_BASE = 'https://lichess.org';
const LICHESS_CLIENT_ID = 'squareeight-chess-web';
const LICHESS_NATIVE_REDIRECT_URI = 'dev.runson.squareeight://lichess-auth';
const LICHESS_AUTH_STORAGE_KEY = 'squareeight_lichess_auth_v1';
const LICHESS_PKCE_STORAGE_KEY = 'squareeight_lichess_pkce_v1';
const LICHESS_SCOPES = ['board:play', 'challenge:read', 'challenge:write'] as const;

interface CapacitorPluginHandle {
  remove: () => Promise<void> | void;
}

interface CapacitorOAuthPlugins {
  App?: {
    addListener?: (
      eventName: 'appUrlOpen',
      cb: (data: { url: string }) => void
    ) => Promise<CapacitorPluginHandle> | CapacitorPluginHandle;
    getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
  };
  Browser?: {
    open?: (opts: { url: string; presentationStyle?: 'fullscreen' | 'popover' }) => Promise<void>;
    close?: () => Promise<void>;
    addListener?: (
      eventName: 'browserFinished',
      cb: () => void
    ) => Promise<CapacitorPluginHandle> | CapacitorPluginHandle;
  };
}

function getCapacitorPlugins(): CapacitorOAuthPlugins | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: { Plugins?: CapacitorOAuthPlugins } }).Capacitor
    ?.Plugins;
}

export const LICHESS_SIGNUP_URL = 'https://lichess.org/signup';
export const LICHESS_CREATE_TOKEN_URL =
  'https://lichess.org/account/oauth/token/create?scopes[]=board:play&scopes[]=challenge:read&scopes[]=challenge:write&description=SquareEight+Chess';

export interface StoredLichessAuth {
  token: string;
  account: LichessAccount;
  savedAtMs: number;
}

interface StoredPkceState {
  verifier: string;
  state: string;
  redirectUri: string;
  createdAtMs: number;
}

export function loadStoredLichessAuth(): StoredLichessAuth | null {
  try {
    const raw = window.localStorage.getItem(LICHESS_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLichessAuth>;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token.trim()) return null;
    if (!parsed.account || typeof parsed.account.username !== 'string') return null;
    return {
      token: parsed.token.trim(),
      account: parsed.account,
      savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveStoredLichessAuth(token: string, account: LichessAccount): StoredLichessAuth {
  const payload: StoredLichessAuth = {
    token: token.trim(),
    account,
    savedAtMs: Date.now(),
  };
  try {
    window.localStorage.setItem(LICHESS_AUTH_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
  return payload;
}

export function clearStoredLichessAuth(): void {
  try {
    window.localStorage.removeItem(LICHESS_AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function canUseLichessPkceRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  if (!window.crypto?.subtle) return false;
  if (isNativeApp()) {
    return Boolean(getCapacitorPlugins()?.Browser?.open);
  }
  try {
    if (window.self !== window.top) return false;
  } catch {
    // Cross-origin iframe throws on window.top access
    return false;
  }
  return true;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomUrlSafeString(byteLen = 32): string {
  const arr = new Uint8Array(byteLen);
  window.crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

async function computeS256Challenge(verifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return base64UrlEncode(new Uint8Array(digest));
}

function getPkceRedirectUri(): string {
  if (isNativeApp()) {
    return LICHESS_NATIVE_REDIRECT_URI;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

export async function startLichessPkceLogin(): Promise<void> {
  if (!canUseLichessPkceRedirect()) {
    throw new Error(
      'Direct Lichess browser login is blocked inside embedded frames. Use the API token button below instead.'
    );
  }
  const verifier = randomUrlSafeString(48);
  const state = randomUrlSafeString(24);
  const challenge = await computeS256Challenge(verifier);
  const redirectUri = getPkceRedirectUri();

  const stored: StoredPkceState = {
    verifier,
    state,
    redirectUri,
    createdAtMs: Date.now(),
  };
  const serialized = JSON.stringify(stored);
  try {
    window.sessionStorage.setItem(LICHESS_PKCE_STORAGE_KEY, serialized);
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    window.localStorage.setItem(LICHESS_PKCE_STORAGE_KEY, serialized);
  } catch {
    // Ignore localStorage errors
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: LICHESS_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: LICHESS_SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });

  const authUrl = `${LICHESS_BASE}/oauth?${params.toString()}`;
  if (isNativeApp()) {
    const browserPlugin = getCapacitorPlugins()?.Browser;
    if (!browserPlugin?.open) {
      throw new Error('Native browser launcher is unavailable.');
    }
    await browserPlugin.open({ url: authUrl, presentationStyle: 'popover' });
    return;
  }

  window.location.assign(authUrl);
}

export interface LichessOAuthCallbackResult {
  handled: boolean;
  auth?: StoredLichessAuth;
  error?: string;
}

async function exchangeLichessPkceCallbackParams(opts: {
  code: string | null;
  state: string | null;
  oauthError: string | null;
  oauthErrorDesc: string | null;
  onCleanUrl?: () => void;
}): Promise<LichessOAuthCallbackResult> {
  let rawPkce: string | null = null;
  try {
    rawPkce =
      window.sessionStorage.getItem(LICHESS_PKCE_STORAGE_KEY) ||
      window.localStorage.getItem(LICHESS_PKCE_STORAGE_KEY);
  } catch {
    rawPkce = null;
  }

  if (!rawPkce) {
    return { handled: false };
  }

  let pkce: StoredPkceState | null = null;
  try {
    pkce = JSON.parse(rawPkce) as StoredPkceState;
  } catch {
    pkce = null;
  }

  const clearPkce = () => {
    try {
      window.sessionStorage.removeItem(LICHESS_PKCE_STORAGE_KEY);
      window.localStorage.removeItem(LICHESS_PKCE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  if (opts.oauthError) {
    clearPkce();
    opts.onCleanUrl?.();
    return {
      handled: true,
      error: opts.oauthErrorDesc || `Lichess login cancelled (${opts.oauthError}).`,
    };
  }

  if (!opts.code || !opts.state || !pkce || pkce.state !== opts.state) {
    return { handled: false };
  }

  clearPkce();
  opts.onCleanUrl?.();

  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: opts.code,
      code_verifier: pkce.verifier,
      redirect_uri: pkce.redirectUri,
      client_id: LICHESS_CLIENT_ID,
    });
    const tokenRes = await fetch(`${LICHESS_BASE}/api/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      const errBody = await safeReadErrorText(tokenRes);
      return {
        handled: true,
        error: errBody || `Failed to complete Lichess login (HTTP ${tokenRes.status}).`,
      };
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    const token = tokenJson.access_token?.trim();
    if (!token) {
      return { handled: true, error: 'Lichess did not return an access token.' };
    }
    const account = await fetchLichessAccount(token);
    const saved = saveStoredLichessAuth(token, account);
    return { handled: true, auth: saved };
  } catch (err) {
    return {
      handled: true,
      error: err instanceof Error ? err.message : 'Unable to complete Lichess OAuth login.',
    };
  }
}

async function processNativeLichessRedirectUrl(rawUrl: string): Promise<LichessOAuthCallbackResult> {
  if (!rawUrl || !rawUrl.startsWith(LICHESS_NATIVE_REDIRECT_URI)) {
    return { handled: false };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { handled: false };
  }
  try {
    await getCapacitorPlugins()?.Browser?.close?.();
  } catch {
    // Custom Tab may already be closed
  }
  return exchangeLichessPkceCallbackParams({
    code: parsed.searchParams.get('code'),
    state: parsed.searchParams.get('state'),
    oauthError: parsed.searchParams.get('error'),
    oauthErrorDesc: parsed.searchParams.get('error_description'),
  });
}

export async function handleLichessOAuthCallbackOnBoot(): Promise<LichessOAuthCallbackResult> {
  if (typeof window === 'undefined') return { handled: false };
  const params = new URLSearchParams(window.location.search);
  const webResult = await exchangeLichessPkceCallbackParams({
    code: params.get('code'),
    state: params.get('state'),
    oauthError: params.get('error'),
    oauthErrorDesc: params.get('error_description'),
    onCleanUrl: () => {
      params.delete('code');
      params.delete('state');
      params.delete('error');
      params.delete('error_description');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    },
  });
  if (webResult.handled || !isNativeApp()) {
    return webResult;
  }

  try {
    const launch = await getCapacitorPlugins()?.App?.getLaunchUrl?.();
    if (launch?.url) {
      return await processNativeLichessRedirectUrl(launch.url);
    }
  } catch {
    // Ignore launch URL check errors
  }
  return { handled: false };
}

export function subscribeNativeLichessOAuthCallback(options: {
  onProcessingChange?: (busy: boolean) => void;
  onResult: (result: LichessOAuthCallbackResult) => void;
}): () => void {
  if (typeof window === 'undefined' || !isNativeApp()) {
    return () => {};
  }
  const plugins = getCapacitorPlugins();
  if (!plugins?.App?.addListener) {
    return () => {};
  }

  let cancelled = false;
  let removeUrlHandle: (() => Promise<void> | void) | null = null;
  let removeBrowserHandle: (() => Promise<void> | void) | null = null;

  const urlHandlePromise = plugins.App.addListener('appUrlOpen', ({ url }) => {
    if (!url || !url.startsWith(LICHESS_NATIVE_REDIRECT_URI)) return;
    options.onProcessingChange?.(true);
    void processNativeLichessRedirectUrl(url)
      .then((res) => {
        if (!cancelled && res.handled) {
          options.onResult(res);
        }
      })
      .finally(() => {
        if (!cancelled) {
          options.onProcessingChange?.(false);
        }
      });
  });

  void Promise.resolve(urlHandlePromise)
    .then((handle) => {
      if (cancelled) {
        void handle?.remove?.();
      } else {
        removeUrlHandle = handle?.remove ?? null;
      }
    })
    .catch(() => {});

  if (plugins.Browser?.addListener) {
    const browserHandlePromise = plugins.Browser.addListener('browserFinished', () => {
      if (!cancelled) {
        options.onProcessingChange?.(false);
      }
    });
    void Promise.resolve(browserHandlePromise)
      .then((handle) => {
        if (cancelled) {
          void handle?.remove?.();
        } else {
          removeBrowserHandle = handle?.remove ?? null;
        }
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    try {
      void removeUrlHandle?.();
      void removeBrowserHandle?.();
    } catch {
      // Ignore cleanup errors
    }
  };
}

async function safeReadErrorText(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text.trim()) return '';
    try {
      const parsed = JSON.parse(text) as { error?: string; global?: string[] };
      if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim();
      if (Array.isArray(parsed.global) && parsed.global.length > 0) return parsed.global.join(' ');
    } catch {
      // Plain text error
    }
    return text.slice(0, 220).trim();
  } catch {
    return '';
  }
}

async function lichessFetch(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token.trim()}`);
  const res = await fetch(`${LICHESS_BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const msg = await safeReadErrorText(res);
    if (res.status === 401) {
      throw new Error(
        msg || 'Lichess token is invalid, expired, or missing the "board:play" permission.'
      );
    }
    if (res.status === 429) {
      throw new Error('Lichess rate limit reached. Wait a few seconds and try again.');
    }
    throw new Error(msg || `Lichess request failed (HTTP ${res.status}).`);
  }
  return res;
}

export async function fetchLichessAccount(token: string): Promise<LichessAccount> {
  const res = await lichessFetch(token, '/api/account', {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!data || typeof data.username !== 'string' || typeof data.id !== 'string') {
    throw new Error('Unexpected response from Lichess /api/account.');
  }
  return {
    id: data.id,
    username: data.username,
    title: typeof data.title === 'string' ? data.title : undefined,
    url: typeof data.url === 'string' ? data.url : `${LICHESS_BASE}/@/${data.username}`,
    perfs: (data.perfs as LichessAccount['perfs']) ?? undefined,
  };
}

export async function verifyAndSaveLichessToken(rawToken: string): Promise<StoredLichessAuth> {
  const cleanToken = rawToken.trim();
  if (!cleanToken) {
    throw new Error('Paste your Lichess API token first.');
  }
  const account = await fetchLichessAccount(cleanToken);
  return saveStoredLichessAuth(cleanToken, account);
}

export async function revokeLichessToken(token: string): Promise<void> {
  try {
    await fetch(`${LICHESS_BASE}/api/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token.trim()}` },
    });
  } catch {
    // Best-effort token revocation
  } finally {
    clearStoredLichessAuth();
  }
}

export async function fetchOngoingLichessGames(token: string): Promise<LichessNowPlayingGame[]> {
  const res = await lichessFetch(token, '/api/account/playing?nb=15', {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json()) as { nowPlaying?: LichessNowPlayingGame[] };
  return Array.isArray(data.nowPlaying) ? data.nowPlaying : [];
}

async function streamNdjson(
  token: string,
  path: string,
  onEvent: (obj: Record<string, unknown>) => void,
  signal: AbortSignal,
  init: RequestInit = {}
): Promise<void> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token.trim()}`);
  headers.set('Accept', 'application/x-ndjson');

  const res = await fetch(`${LICHESS_BASE}${path}`, {
    ...init,
    headers,
    signal,
  });
  if (!res.ok) {
    const msg = await safeReadErrorText(res);
    if (res.status === 401) {
      throw new Error(msg || 'Lichess token unauthorized or missing board:play scope.');
    }
    throw new Error(msg || `Lichess stream failed (HTTP ${res.status}).`);
  }
  if (!res.body) {
    throw new Error('Streaming is not supported by this browser.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line) as Record<string, unknown>;
          onEvent(parsed);
        } catch {
          // Ignore malformed keepalive fragments
        }
      }
    }
    const tail = buffer.trim();
    if (tail && !signal.aborted) {
      try {
        onEvent(JSON.parse(tail) as Record<string, unknown>);
      } catch {
        // Ignore partial tail
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

export interface LichessEventStreamCallbacks {
  onGameStart: (game: LichessNowPlayingGame) => void;
  onGameFinish: (gameId: string) => void;
  onChallenge: (challenge: LichessChallenge) => void;
  onChallengeCanceled: (challengeId: string) => void;
  onChallengeDeclined: (challengeId: string) => void;
  onError?: (err: Error) => void;
}

export function subscribeLichessEvents(
  token: string,
  callbacks: LichessEventStreamCallbacks
): () => void {
  const controller = new AbortController();
  let retryTimer: number | null = null;
  let stopped = false;

  const connect = async () => {
    while (!stopped && !controller.signal.aborted) {
      try {
        await streamNdjson(
          token,
          '/api/stream/event',
          (ev) => {
            const type = ev.type;
            if (type === 'gameStart' && ev.game) {
              callbacks.onGameStart(ev.game as LichessNowPlayingGame);
            } else if (type === 'gameFinish' && ev.game) {
              const g = ev.game as { gameId?: string; id?: string };
              const id = g.gameId || g.id;
              if (id) callbacks.onGameFinish(id);
            } else if (type === 'challenge' && ev.challenge) {
              callbacks.onChallenge(ev.challenge as LichessChallenge);
            } else if (type === 'challengeCanceled' && ev.challenge) {
              const ch = ev.challenge as { id?: string };
              if (ch.id) callbacks.onChallengeCanceled(ch.id);
            } else if (type === 'challengeDeclined' && ev.challenge) {
              const ch = ev.challenge as { id?: string };
              if (ch.id) callbacks.onChallengeDeclined(ch.id);
            }
          },
          controller.signal
        );
      } catch (err) {
        if (stopped || controller.signal.aborted) return;
        const errorObj = err instanceof Error ? err : new Error('Lichess event stream disconnected.');
        callbacks.onError?.(errorObj);
        if (/unauthorized|invalid|401/i.test(errorObj.message)) {
          return;
        }
      }
      if (stopped || controller.signal.aborted) break;
      await new Promise<void>((resolve) => {
        retryTimer = window.setTimeout(resolve, 3000);
      });
    }
  };

  void connect();

  return () => {
    stopped = true;
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    controller.abort();
  };
}

function parseUserSummary(raw: unknown): {
  id: string;
  name: string;
  title?: string;
  rating?: number;
  provisional?: boolean;
  aiLevel?: number;
} {
  const u = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const aiLevel = typeof u.aiLevel === 'number' ? u.aiLevel : undefined;
  return {
    id: typeof u.id === 'string' ? u.id : aiLevel ? `ai-${aiLevel}` : 'lichess-player',
    name:
      typeof u.name === 'string' && u.name
        ? u.name
        : aiLevel
          ? `Stockfish Level ${aiLevel}`
          : 'Lichess Player',
    title: typeof u.title === 'string' ? u.title : undefined,
    rating: typeof u.rating === 'number' ? u.rating : undefined,
    provisional: Boolean(u.provisional),
    aiLevel,
  };
}

export interface LichessGameStreamCallbacks {
  onUpdate: (state: LichessGameState) => void;
  onChat: (msg: LichessChatMessage) => void;
  onError?: (err: Error) => void;
}

export function subscribeLichessGame(
  token: string,
  gameId: string,
  callbacks: LichessGameStreamCallbacks
): () => void {
  const controller = new AbortController();
  let stopped = false;
  let retryTimer: number | null = null;
  let current: LichessGameState | null = null;

  const applyStateFields = (base: LichessGameState, s: Record<string, unknown>): LichessGameState => {
    const status = (typeof s.status === 'string' ? s.status : base.status) as LichessGameStatus;
    const winner =
      s.winner === 'white' || s.winner === 'black' ? s.winner : status === 'started' ? undefined : base.winner;
    return {
      ...base,
      moves: typeof s.moves === 'string' ? s.moves : base.moves,
      wtime: typeof s.wtime === 'number' ? s.wtime : base.wtime,
      btime: typeof s.btime === 'number' ? s.btime : base.btime,
      winc: typeof s.winc === 'number' ? s.winc : base.winc,
      binc: typeof s.binc === 'number' ? s.binc : base.binc,
      status,
      winner,
      wdraw: Boolean(s.wdraw),
      bdraw: Boolean(s.bdraw),
      wtakeback: Boolean(s.wtakeback),
      btakeback: Boolean(s.btakeback),
    };
  };

  const connect = async () => {
    while (!stopped && !controller.signal.aborted) {
      try {
        await streamNdjson(
          token,
          `/api/board/game/stream/${encodeURIComponent(gameId)}`,
          (ev) => {
            if (ev.type === 'gameFull') {
              const variantObj = (ev.variant as Record<string, unknown>) ?? {};
              const clockObj = (ev.clock as Record<string, unknown>) ?? {};
              const rawState = (ev.state as Record<string, unknown>) ?? {};
              const initialFen =
                typeof ev.initialFen === 'string' && ev.initialFen && ev.initialFen !== 'startpos'
                  ? ev.initialFen
                  : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
              const base: LichessGameState = {
                gameId: typeof ev.id === 'string' ? ev.id : gameId,
                fullId: typeof ev.fullId === 'string' ? ev.fullId : undefined,
                variantKey: typeof variantObj.key === 'string' ? variantObj.key : 'standard',
                variantName: typeof variantObj.name === 'string' ? variantObj.name : 'Standard',
                rated: Boolean(ev.rated),
                speed: typeof ev.speed === 'string' ? ev.speed : 'rapid',
                clockInitialMs: typeof clockObj.initial === 'number' ? clockObj.initial : 0,
                clockIncrementMs: typeof clockObj.increment === 'number' ? clockObj.increment : 0,
                white: parseUserSummary(ev.white),
                black: parseUserSummary(ev.black),
                initialFen,
                moves: '',
                wtime: typeof clockObj.initial === 'number' ? clockObj.initial : 0,
                btime: typeof clockObj.initial === 'number' ? clockObj.initial : 0,
                winc: typeof clockObj.increment === 'number' ? clockObj.increment : 0,
                binc: typeof clockObj.increment === 'number' ? clockObj.increment : 0,
                status: 'started',
                url: `${LICHESS_BASE}/${typeof ev.id === 'string' ? ev.id : gameId}`,
              };
              current = applyStateFields(base, rawState);
              callbacks.onUpdate(current);
            } else if (ev.type === 'gameState' && current) {
              current = applyStateFields(current, ev);
              callbacks.onUpdate(current);
            } else if (ev.type === 'chatLine') {
              callbacks.onChat({
                username: typeof ev.username === 'string' ? ev.username : 'Lichess',
                text: typeof ev.text === 'string' ? ev.text : '',
                room: ev.room === 'spectator' ? 'spectator' : 'player',
              });
            } else if (ev.type === 'opponentGone' && current) {
              current = {
                ...current,
                opponentGone: Boolean(ev.gone),
                claimWinInSeconds:
                  typeof ev.claimWinInSeconds === 'number' ? ev.claimWinInSeconds : undefined,
              };
              callbacks.onUpdate(current);
            }
          },
          controller.signal
        );
        // Clean stream termination usually means game ended
        return;
      } catch (err) {
        if (stopped || controller.signal.aborted) return;
        const errorObj = err instanceof Error ? err : new Error('Lichess game stream interrupted.');
        callbacks.onError?.(errorObj);
        if (/401|404|unauthorized/i.test(errorObj.message)) return;
      }
      if (stopped || controller.signal.aborted) break;
      await new Promise<void>((resolve) => {
        retryTimer = window.setTimeout(resolve, 2500);
      });
    }
  };

  void connect();

  return () => {
    stopped = true;
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    controller.abort();
  };
}

export async function createLichessSeek(
  token: string,
  params: {
    rated: boolean;
    timeMin: number;
    incrementSec: number;
    color: 'random' | 'white' | 'black';
    variant?: string;
  },
  signal: AbortSignal
): Promise<void> {
  const body = new URLSearchParams({
    rated: String(params.rated),
    time: String(params.timeMin),
    increment: String(params.incrementSec),
    color: params.color,
    variant: params.variant ?? 'standard',
  });
  // Lichess keeps /api/board/seek open until matched or aborted by client.
  await streamNdjson(
    token,
    '/api/board/seek',
    () => {},
    signal,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );
}

export async function challengeLichessUser(
  token: string,
  username: string,
  params: {
    rated: boolean;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }
): Promise<LichessChallenge | null> {
  const cleanUser = username.trim().replace(/^@/, '');
  if (!cleanUser) throw new Error('Enter a Lichess username first.');
  const body = new URLSearchParams({
    rated: String(params.rated),
    'clock.limit': String(params.clockLimitSec),
    'clock.increment': String(params.clockIncrementSec),
    color: params.color,
    variant: 'standard',
  });
  const res = await lichessFetch(token, `/api/challenge/${encodeURIComponent(cleanUser)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
  });
  try {
    const data = (await res.json()) as LichessChallenge;
    return data;
  } catch {
    return null;
  }
}

export async function challengeLichessAi(
  token: string,
  params: {
    level: number;
    clockLimitSec: number;
    clockIncrementSec: number;
    color: 'random' | 'white' | 'black';
  }
): Promise<{ id?: string; fullId?: string }> {
  const body = new URLSearchParams({
    level: String(Math.max(1, Math.min(8, Math.round(params.level)))),
    'clock.limit': String(params.clockLimitSec),
    'clock.increment': String(params.clockIncrementSec),
    color: params.color,
    variant: 'standard',
  });
  const res = await lichessFetch(token, '/api/challenge/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body.toString(),
  });
  return (await res.json()) as { id?: string; fullId?: string };
}

export async function acceptLichessChallenge(token: string, challengeId: string): Promise<void> {
  await lichessFetch(token, `/api/challenge/${encodeURIComponent(challengeId)}/accept`, {
    method: 'POST',
  });
}

export async function declineLichessChallenge(token: string, challengeId: string): Promise<void> {
  await lichessFetch(token, `/api/challenge/${encodeURIComponent(challengeId)}/decline`, {
    method: 'POST',
  });
}

export async function cancelLichessChallenge(token: string, challengeId: string): Promise<void> {
  await lichessFetch(token, `/api/challenge/${encodeURIComponent(challengeId)}/cancel`, {
    method: 'POST',
  });
}

export async function sendLichessMove(
  token: string,
  gameId: string,
  uciMove: string,
  offeringDraw?: boolean
): Promise<void> {
  const query = offeringDraw ? '?offeringDraw=true' : '';
  await lichessFetch(
    token,
    `/api/board/game/${encodeURIComponent(gameId)}/move/${encodeURIComponent(uciMove)}${query}`,
    { method: 'POST' }
  );
}

export async function abortLichessGame(token: string, gameId: string): Promise<void> {
  await lichessFetch(token, `/api/board/game/${encodeURIComponent(gameId)}/abort`, {
    method: 'POST',
  });
}

export async function resignLichessGame(token: string, gameId: string): Promise<void> {
  await lichessFetch(token, `/api/board/game/${encodeURIComponent(gameId)}/resign`, {
    method: 'POST',
  });
}

export async function handleLichessDraw(
  token: string,
  gameId: string,
  accept: boolean
): Promise<void> {
  await lichessFetch(
    token,
    `/api/board/game/${encodeURIComponent(gameId)}/draw/${accept ? 'yes' : 'no'}`,
    { method: 'POST' }
  );
}

export async function claimLichessVictory(token: string, gameId: string): Promise<void> {
  await lichessFetch(token, `/api/board/game/${encodeURIComponent(gameId)}/claim-victory`, {
    method: 'POST',
  });
}

export async function sendLichessChat(
  token: string,
  gameId: string,
  text: string,
  room: 'player' | 'spectator' = 'player'
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const body = new URLSearchParams({
    room,
    text: clean.slice(0, 140),
  });
  await lichessFetch(token, `/api/board/game/${encodeURIComponent(gameId)}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
}
