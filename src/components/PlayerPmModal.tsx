import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Lock, MessageSquare, Send, Shield, X } from 'lucide-react';
import {
  markAdminPmRead,
  sendAdminPmMessage,
  subscribeToAdminPmMessages,
} from '../engine/adminService';
import type { AdminChatMessageRecord, AdminChatThreadRecord } from '../types/admin';

interface PlayerPmModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  playerName: string;
  threads: AdminChatThreadRecord[];
  initialChatId: string | null;
}

function formatPmTime(tsMs: number): string {
  if (!tsMs) return '';
  try {
    return new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const PlayerPmModal: React.FC<PlayerPmModalProps> = ({
  open,
  onClose,
  user,
  playerName,
  threads,
  initialChatId,
}) => {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(initialChatId);
  const [messages, setMessages] = useState<AdminChatMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialChatId && threads.some((t) => t.id === initialChatId)) {
      setSelectedChatId(initialChatId);
    } else if (!selectedChatId || !threads.some((t) => t.id === selectedChatId)) {
      setSelectedChatId(threads[0]?.id ?? null);
    }
  }, [initialChatId, open, selectedChatId, threads]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedChatId) ?? threads[0] ?? null,
    [selectedChatId, threads]
  );

  useEffect(() => {
    if (!open || !activeThread) {
      setMessages([]);
      return;
    }
    return subscribeToAdminPmMessages(
      activeThread.id,
      (rows) => setMessages(rows),
      (err) => {
        setError(err instanceof Error ? err.message : 'Unable to load conversation.');
      }
    );
  }, [activeThread, open]);

  useEffect(() => {
    if (!open || !activeThread || activeThread.unreadForPlayer <= 0) return;
    void markAdminPmRead({ chatId: activeThread.id, role: 'player' });
  }, [activeThread, open, messages.length]);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, activeThread?.id]);

  if (!open) return null;

  const isClosed = activeThread?.status === 'closed';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeThread || isClosed || sending) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    try {
      await sendAdminPmMessage({
        chatId: activeThread.id,
        user,
        senderName: playerName,
        senderRole: 'player',
        text,
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-pm-title"
        className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] shadow-2xl overflow-hidden my-auto animate-chess-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-stone-200/80 dark:border-stone-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="player-pm-title"
                className="font-display text-base font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                Moderator Direct Chat
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                Private 1-on-1 conversation with SquareEight moderation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close direct chat"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!activeThread ? (
          <div className="px-6 py-12 text-center space-y-2">
            <MessageSquare className="w-6 h-6 mx-auto text-stone-400" aria-hidden="true" />
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
              No active moderator conversations
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              When a SquareEight moderator opens a private chat with your account, it will appear here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            {threads.length > 1 && (
              <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-stone-200/70 dark:border-stone-800/70 bg-stone-50/70 dark:bg-stone-900/50 overflow-x-auto">
                {threads.map((t) => {
                  const selected = t.id === activeThread.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedChatId(t.id);
                        setError(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        selected
                          ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs border border-stone-200 dark:border-stone-700'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                      }`}
                    >
                      <span>{t.adminName}</span>
                      {t.unreadForPlayer > 0 && (
                        <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          ({t.unreadForPlayer})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Thread Meta Strip */}
            <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-stone-200/70 dark:border-stone-800/70 bg-stone-50/40 dark:bg-stone-900/30 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                  Moderator: {activeThread.adminName}
                </span>
              </div>
              <span
                className={`font-mono text-[10px] font-bold uppercase ${
                  isClosed
                    ? 'text-stone-500 dark:text-stone-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isClosed ? 'Thread Closed' : 'Open'}
              </span>
            </div>

            {/* Messages */}
            <div
              ref={listRef}
              className="p-5 space-y-3 h-80 overflow-y-auto bg-stone-50/50 dark:bg-stone-950/30"
            >
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-1">
                  <p className="text-xs font-medium text-stone-600 dark:text-stone-300">
                    {activeThread.lastMessageText || 'Moderator started a private chat.'}
                  </p>
                  <p className="text-[11px] text-stone-400 dark:text-stone-500">
                    {isClosed ? 'This conversation is closed.' : 'You can send a reply below.'}
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderRole === 'player';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5 px-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                        <span
                          className={`font-semibold ${
                            msg.senderRole === 'admin'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {isMine ? (playerName.trim() || msg.senderName) : `${msg.senderName} (Mod)`}
                        </span>
                        {msg.createdAtMs > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatPmTime(msg.createdAtMs)}
                            </span>
                          </>
                        )}
                      </div>
                      <div
                        className={`max-w-[85%] rounded-xl px-3.5 py-2 text-xs leading-relaxed break-words ${
                          isMine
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

            {error && (
              <div className="px-5 py-2 text-[11px] text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30 border-t border-red-200/70 dark:border-red-900/50">
                {error}
              </div>
            )}

            {isClosed ? (
              <div className="flex items-center gap-2 px-5 py-3.5 border-t border-stone-200/80 dark:border-stone-800/80 bg-stone-50/70 dark:bg-stone-900/50 text-xs text-stone-600 dark:text-stone-400">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>A moderator has closed this thread. Replies are disabled unless reopened.</span>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="flex items-center gap-2 px-5 py-3.5 border-t border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#161614]"
              >
                <input
                  type="text"
                  value={draft}
                  maxLength={500}
                  disabled={!user || sending}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a reply to moderation…"
                  className="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!user || sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
