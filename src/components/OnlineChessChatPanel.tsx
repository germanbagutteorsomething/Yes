import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { MessageSquare, Send } from 'lucide-react';
import {
  sendOnlineChessChatMessage,
  type OnlineChessChatMessage,
  type OnlineChessGame,
} from '../engine/onlineChessService';
import { useStaffBadges } from '../hooks/useStaffBadges';
import { StaffBadge, getStaffTileClasses } from './StaffBadge';

interface OnlineChessChatPanelProps {
  game: OnlineChessGame;
  user: User | null;
  nickname: string;
  messages: OnlineChessChatMessage[];
}

const QUICK_PHRASES = ['Good luck!', 'Nice move!', 'GG!', 'Rematch?'];

function formatChatTime(tsMs: number): string {
  if (!tsMs) return '';
  try {
    return new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const OnlineChessChatPanel: React.FC<OnlineChessChatPanelProps> = ({
  game,
  user,
  nickname,
  messages,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const staffBadges = useStaffBadges(user);

  const isParticipant = Boolean(
    user && (game.whiteUid === user.uid || game.blackUid === user.uid)
  );
  const chatDisabled = !isParticipant || game.status === 'aborted';

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const sendText = async (text: string) => {
    if (!user || chatDisabled || sending) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      await sendOnlineChessChatMessage({
        game,
        user,
        nickname,
        text: trimmed,
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(draft);
  };

  return (
    <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-stone-200/80 dark:border-stone-800/80">
        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-stone-100">
          <MessageSquare className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>Match Chat</span>
        </div>
        <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
          Room {game.id}
        </span>
      </div>

      <div
        ref={listRef}
        className="p-3 space-y-2 h-60 overflow-y-auto bg-stone-50/50 dark:bg-stone-950/30"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3">
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
              No messages yet.
            </p>
            <p className="mt-0.5 text-[11px] text-stone-400 dark:text-stone-500">
              {game.status === 'open'
                ? 'Waiting for opponent — you can still drop a greeting.'
                : 'Send a quick message to your opponent.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user?.uid === msg.senderUid;
            const senderBadge = msg.senderUid ? staffBadges.get(msg.senderUid) ?? null : null;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5 px-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                  <span className="font-semibold text-stone-700 dark:text-stone-300">
                    {isMine ? (nickname.trim() || msg.senderName) : msg.senderName}
                  </span>
                  <StaffBadge badge={senderBadge} size="xs" />
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {msg.senderColor === 'w' ? 'White' : 'Black'}
                  </span>
                  {msg.createdAtMs > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatChatTime(msg.createdAtMs)}
                      </span>
                    </>
                  )}
                </div>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-1.5 text-xs leading-relaxed break-words ${
                    isMine
                      ? `bg-emerald-700 text-white ${senderBadge ? 'ring-1 ring-amber-400/60' : ''}`
                      : senderBadge
                        ? `border ${getStaffTileClasses(senderBadge)} text-stone-900 dark:text-stone-100`
                        : 'border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      {!chatDisabled && (
        <div className="px-3 pt-2 flex flex-wrap gap-1 border-t border-stone-200/70 dark:border-stone-800/70 bg-white dark:bg-stone-900">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              disabled={sending}
              onClick={() => void sendText(phrase)}
              className="rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2 py-0.5 text-[10px] font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-50 transition-colors"
            >
              {phrase}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="px-3 pt-1.5 text-[11px] text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-2.5 flex items-center gap-1.5 bg-white dark:bg-stone-900"
      >
        <input
          type="text"
          value={draft}
          maxLength={240}
          disabled={chatDisabled || sending}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            game.status === 'aborted'
              ? 'Room aborted — chat locked'
              : !isParticipant
                ? 'Only match players can chat'
                : 'Message opponent…'
          }
          className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={chatDisabled || sending || !draft.trim()}
          aria-label="Send chat message"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-40 transition-colors shrink-0"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};
