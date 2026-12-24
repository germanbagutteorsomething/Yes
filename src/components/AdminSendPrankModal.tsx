import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  BatteryWarning,
  Binary,
  Bird,
  Bug,
  Crosshair,
  Crown,
  Disc3,
  Eye,
  Flame,
  Ghost,
  Loader2,
  Moon,
  Play,
  RefreshCw,
  Search,
  Send,
  Siren,
  Skull,
  Sparkles,
  Terminal,
  Trophy,
  Tv,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { adminSendPrankEffect, canUserAccessJumpscares } from '../engine/adminService';
import type { LeaderboardEntry } from '../engine/leaderboardService';
import {
  ADMIN_CONTROLLED_GAMES,
  type AdminActiveArea,
  type OnlinePresenceRecord,
} from '../types/admin';
import {
  PRANK_EFFECTS,
  getPrankEffectDef,
  type ActivePrankPayload,
  type PrankEffectId,
} from '../types/prankFx';

interface AdminSendPrankModalProps {
  open: boolean;
  adminUser: User | null;
  initialTargetUid?: string;
  initialTargetNickname?: string;
  initialEffectId?: PrankEffectId;
  onlinePlayers: OnlinePresenceRecord[];
  leaderboardEntries: LeaderboardEntry[];
  onClose: () => void;
  onPreview: (payload: ActivePrankPayload) => void;
  onSent: (summary: string) => void;
}

function getEffectIcon(id: PrankEffectId): React.ReactNode {
  switch (id) {
    case 'skull_666':
      return <Skull className="w-4 h-4 text-red-500" aria-hidden="true" />;
    case 'shadow_eyes':
      return <Eye className="w-4 h-4 text-rose-400" aria-hidden="true" />;
    case 'phantom_clown':
      return <Sparkles className="w-4 h-4 text-fuchsia-400" aria-hidden="true" />;
    case 'spider_swarm':
      return <Bug className="w-4 h-4 text-amber-400" aria-hidden="true" />;
    case 'cyber_breach':
      return <Terminal className="w-4 h-4 text-cyan-400" aria-hidden="true" />;
    case 'fake_bsod':
      return <AlertTriangle className="w-4 h-4 text-sky-400" aria-hidden="true" />;
    case 'mirror_flip':
      return <Zap className="w-4 h-4 text-violet-400" aria-hidden="true" />;
    case 'disco_troll':
      return <Crown className="w-4 h-4 text-emerald-400" aria-hidden="true" />;
    case 'blood_ghost':
      return <Ghost className="w-4 h-4 text-zinc-100" aria-hidden="true" />;
    case 'weeping_doll':
      return <Moon className="w-4 h-4 text-amber-200" aria-hidden="true" />;
    case 'checkmate_reaper':
      return <Flame className="w-4 h-4 text-emerald-400" aria-hidden="true" />;
    case 'watcher_eyes':
      return <Eye className="w-4 h-4 text-red-500" aria-hidden="true" />;
    case 'demon_static':
      return <Tv className="w-4 h-4 text-zinc-300" aria-hidden="true" />;
    case 'cracked_glass':
      return <Crosshair className="w-4 h-4 text-sky-300" aria-hidden="true" />;
    case 'siren_lockdown':
      return <Siren className="w-4 h-4 text-orange-400" aria-hidden="true" />;
    case 'fake_battery':
      return <BatteryWarning className="w-4 h-4 text-red-400" aria-hidden="true" />;
    case 'fake_update':
      return <RefreshCw className="w-4 h-4 text-sky-300" aria-hidden="true" />;
    case 'fake_wifi':
      return <WifiOff className="w-4 h-4 text-zinc-300" aria-hidden="true" />;
    case 'fake_chess_ban':
      return <Ban className="w-4 h-4 text-rose-400" aria-hidden="true" />;
    case 'fake_jackpot':
      return <Trophy className="w-4 h-4 text-amber-300" aria-hidden="true" />;
    case 'matrix_rain':
      return <Binary className="w-4 h-4 text-emerald-400" aria-hidden="true" />;
    case 'rick_wave':
      return <Disc3 className="w-4 h-4 text-fuchsia-300" aria-hidden="true" />;
    case 'duck_invasion':
      return <Bird className="w-4 h-4 text-yellow-300" aria-hidden="true" />;
    case 'mosquito_buzz':
      return <Bug className="w-4 h-4 text-lime-300" aria-hidden="true" />;
  }
}

export const AdminSendPrankModal: React.FC<AdminSendPrankModalProps> = ({
  open,
  adminUser,
  initialTargetUid = '',
  initialTargetNickname = '',
  initialEffectId = 'skull_666',
  onlinePlayers,
  leaderboardEntries,
  onClose,
  onPreview,
  onSent,
}) => {
  const [targetMode, setTargetMode] = useState<'person' | 'broadcast'>('person');
  const [targetUid, setTargetUid] = useState(initialTargetUid);
  const [targetName, setTargetName] = useState(initialTargetNickname);
  const [targetGame, setTargetGame] = useState<'all' | AdminActiveArea>('all');
  const [playerQuery, setPlayerQuery] = useState('');
  const [selectedEffectId, setSelectedEffectId] = useState<PrankEffectId>(initialEffectId);
  const [effectFilter, setEffectFilter] = useState<'all' | 'jumpscare' | 'prank'>('all');
  const [customHeadline, setCustomHeadline] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTargetUid(initialTargetUid);
    setTargetName(initialTargetNickname);
    setTargetMode('person');
    setSelectedEffectId(initialEffectId);
    setEffectFilter('all');
    setCustomHeadline('');
    setCustomMessage('');
    setPlayerQuery('');
    setError(null);
  }, [open, initialTargetUid, initialTargetNickname, initialEffectId]);

  const knownPlayers = useMemo(() => {
    const map = new Map<string, { uid: string; nickname: string; online: boolean; area?: string }>();
    for (const p of onlinePlayers) {
      map.set(p.uid, {
        uid: p.uid,
        nickname: p.nickname,
        online: true,
        area: p.activeGame,
      });
    }
    for (const lb of leaderboardEntries) {
      if (!map.has(lb.uid)) {
        map.set(lb.uid, {
          uid: lb.uid,
          nickname: lb.nickname,
          online: false,
        });
      }
    }
    const q = playerQuery.trim().toLowerCase();
    const list = Array.from(map.values());
    if (!q) return list.slice(0, 24);
    return list
      .filter(
        (p) =>
          p.nickname.toLowerCase().includes(q) ||
          p.uid.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [leaderboardEntries, onlinePlayers, playerQuery]);

  if (!open || !canUserAccessJumpscares(adminUser)) return null;

  const activeDef = getPrankEffectDef(selectedEffectId);

  const handlePreview = (effectOverride?: PrankEffectId) => {
    const fxId = effectOverride ?? selectedEffectId;
    const def = getPrankEffectDef(fxId);
    onPreview({
      effectId: fxId,
      headline: (fxId === selectedEffectId ? customHeadline.trim() : '') || def.defaultHeadline,
      message: (fxId === selectedEffectId ? customMessage.trim() : '') || def.defaultMessage,
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || !canUserAccessJumpscares(adminUser)) return;
    const cleanUid = targetMode === 'person' ? targetUid.trim() : '';
    if (targetMode === 'person' && !cleanUid) {
      setError('Pick a player or enter a UID first (or switch to Broadcast).');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await adminSendPrankEffect({
        adminUser,
        targetUid: cleanUid,
        targetGame: targetMode === 'person' ? 'all' : targetGame,
        effectId: selectedEffectId,
        headline: customHeadline.trim() || undefined,
        message: customMessage.trim() || undefined,
      });
      const targetLabel = cleanUid
        ? targetName
          ? `${targetName} (${cleanUid.slice(0, 8)}…)`
          : cleanUid
        : targetGame === 'all'
          ? 'all connected players'
          : targetGame;
      onSent(`Sent "${activeDef.name}" to ${targetLabel}.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send effect.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/70 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Send Jumpscare or Prank Effect"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#171715] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-900/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-red-600/15 text-red-600 dark:text-red-400 shrink-0">
              <Skull className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 truncate">
                Send Jumpscare &amp; Prank Effect
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                {targetMode === 'person' && targetUid
                  ? `Target: ${targetName || 'Player'} (${targetUid})`
                  : 'Triggers live with full-screen visuals + sound on the recipient’s screen'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close jumpscare modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-200/70 dark:hover:bg-stone-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSend(e)} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Recipient Section */}
          <div className="space-y-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                1. Pick Recipient
              </span>
              <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTargetMode('person')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    targetMode === 'person'
                      ? 'bg-emerald-700 text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  Specific Person
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('broadcast')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    targetMode === 'broadcast'
                      ? 'bg-rose-600 text-white'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  <Users className="w-3 h-3" />
                  <span>Broadcast</span>
                </button>
              </div>
            </div>

            {targetMode === 'person' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={playerQuery}
                      onChange={(e) => setPlayerQuery(e.target.value)}
                      placeholder="Filter online / known players..."
                      className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 pl-8 pr-3 py-1.5 text-xs text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <input
                    type="text"
                    value={targetUid}
                    onChange={(e) => {
                      setTargetUid(e.target.value);
                      setTargetName('');
                    }}
                    placeholder="Target UID..."
                    className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-1.5 font-mono text-xs text-stone-900 dark:text-stone-100"
                  />
                </div>

                {knownPlayers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
                    {knownPlayers.map((p) => {
                      const selected = targetUid === p.uid;
                      return (
                        <button
                          key={p.uid}
                          type="button"
                          onClick={() => {
                            setTargetUid(p.uid);
                            setTargetName(p.nickname);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            selected
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:border-red-400'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              p.online ? 'bg-emerald-400' : 'bg-stone-400'
                            }`}
                          />
                          <span>{p.nickname}</span>
                          {p.area && (
                            <span className="opacity-70 text-[10px]">({p.area})</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Target Channel
                </label>
                <select
                  value={targetGame}
                  onChange={(e) => setTargetGame(e.target.value as 'all' | AdminActiveArea)}
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
                >
                  <option value="all">All Connected Players</option>
                  <option value="hub">Arcade Hub Only</option>
                  {ADMIN_CONTROLLED_GAMES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label} Only
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Effect Grid */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                2. Choose Jumpscare or Prank Effect
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 p-0.5 text-[10px]">
                {(
                  [
                    { id: 'all', label: `All (${PRANK_EFFECTS.length})` },
                    {
                      id: 'jumpscare',
                      label: `Jumpscares (${PRANK_EFFECTS.filter((f) => f.category === 'jumpscare').length})`,
                    },
                    {
                      id: 'prank',
                      label: `Pranks (${PRANK_EFFECTS.filter((f) => f.category === 'prank').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEffectFilter(tab.id)}
                    className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                      effectFilter === tab.id
                        ? 'bg-red-600 text-white'
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-0.5">
              {PRANK_EFFECTS.filter(
                (fx) => effectFilter === 'all' || fx.category === effectFilter
              ).map((fx) => {
                const selected = selectedEffectId === fx.id;
                return (
                  <div
                    key={fx.id}
                    onClick={() => setSelectedEffectId(fx.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition-all ${
                      selected
                        ? 'border-red-500 dark:border-red-400 bg-red-50/70 dark:bg-red-950/30 ring-1 ring-red-500/40'
                        : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/60 hover:border-stone-300 dark:hover:border-stone-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-stone-900/90 dark:bg-stone-800 shrink-0">
                          {getEffectIcon(fx.id)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                            {fx.name}
                          </div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                            {fx.badge} · {(fx.durationMs / 1000).toFixed(1)}s
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedEffectId(fx.id);
                          handlePreview(fx.id);
                        }}
                        title="Preview on your screen"
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2 py-1 text-[10px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 shrink-0"
                      >
                        <Play className="w-2.5 h-2.5" />
                        <span>Test</span>
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-stone-600 dark:text-stone-400 leading-snug">
                      {fx.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Custom Headline & Message */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                Custom Headline (optional)
              </label>
              <input
                type="text"
                maxLength={56}
                value={customHeadline}
                onChange={(e) => setCustomHeadline(e.target.value)}
                placeholder={activeDef.defaultHeadline}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                Custom Message (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder={activeDef.defaultMessage}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => handlePreview()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview on My Screen</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="rounded-xl border border-stone-200 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending || (targetMode === 'person' && !targetUid.trim())}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {targetMode === 'person'
                    ? `Send ${activeDef.name}`
                    : `Broadcast ${activeDef.name}`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
