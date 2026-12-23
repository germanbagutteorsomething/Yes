import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import type { LichessChatMessage } from '../types/lichess';

interface LichessChatPanelProps {
  gameId: string;
  myUsername: string;
  messages: LichessChatMessage[];
  disabled?: boolean;
  onSendMessage: (text: string) => Promise<void>;
}

const QUICK_PHRASES = ['Good luck!', 'Good game!', 'Well played!'];

export const LichessChatPanel: React.FC<LichessChatPanelProps> = ({
  gameId,
  myUsername,
  messages,
  disabled = false,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const playerMessages = messages.filter((m) => m.room === 'player');

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [playerMessages.length]);

  const sendText = async (text: string) => {
    if (disabled || sending) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      await onSendMessage(trimmed);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send Lichess message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-stone-200/80 dark:border-stone-800/80">
        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900 dark:text-stone-100">
          <MessageSquare className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span>Lichess Match Chat</span>
        </div>
        <span className="font-mono text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
          #{gameId}
        </span>
      </div>

      <div
        ref={listRef}
        className="p-3 space-y-2 h-60 overflow-y-auto bg-stone-50/50 dark:bg-stone-950/30"
      >
        {playerMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3">
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
              No Lichess messages yet.
            </p>
            <p className="mt-0.5 text-[11px] text-stone-400 dark:text-stone-500">
              Messages sync live with Lichess.org (140 character limit).
            </p>
          </div>
        ) : (
          playerMessages.map((msg, idx) => {
            const isMine =
              msg.username.toLowerCase() === myUsername.toLowerCase();
            const isSystem = msg.username.toLowerCase() === 'lichess';
            return (
              <div
                key={`${msg.username}-${idx}`}
                className={`flex flex-col ${
                  isSystem ? 'items-center' : isMine ? 'items-end' : 'items-start'
                }`}
              >
                {!isSystem && (
                  <div className="mb-0.5 px-0.5 text-[10px] text-stone-500 dark:text-stone-400 font-semibold">
                    {isMine ? (myUsername || msg.username) : msg.username}
                  </div>
                )}
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-1.5 text-xs leading-relaxed break-words ${
                    isSystem
                      ? 'bg-stone-200/70 dark:bg-stone-800 text-stone-600 dark:text-stone-300 text-[11px] italic'
                      : isMine
                        ? 'bg-emerald-700 text-white'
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

      {!disabled && (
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
        onSubmit={(e) => {
          e.preventDefault();
          void sendText(draft);
        }}
        className="p-2.5 flex items-center gap-1.5 bg-white dark:bg-stone-900"
      >
        <input
          type="text"
          value={draft}
          maxLength={140}
          disabled={disabled || sending}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message on Lichess…"
          className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-2.5 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || sending || !draft.trim()}
          aria-label="Send Lichess message"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-40 transition-colors shrink-0"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
};
