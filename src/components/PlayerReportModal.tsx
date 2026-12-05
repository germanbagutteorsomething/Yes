import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Flag, Loader2, X } from 'lucide-react';
import { submitFeedbackReport } from '../engine/adminService';
import type { AdminActiveArea, FeedbackReportCategory } from '../types/admin';

interface PlayerReportModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  playerName: string;
  currentArea: AdminActiveArea;
  onEnsureAuth: () => Promise<User | null>;
}

const AREA_OPTIONS: { id: AdminActiveArea; label: string }[] = [
  { id: 'hub', label: 'Arcade Hub' },
  { id: 'chess', label: 'SquareEight Chess' },
  { id: 'drift', label: 'Apex GT Racing 3D' },
  { id: 'ski', label: 'Cork7 Alpine Ski' },
  { id: 'pool', label: 'Pool 2.0 Billiards' },
  { id: 'heist', label: 'Metro Heist 3D' },
  { id: 'brawl', label: 'Skybound Brawl' },
];

export const PlayerReportModal: React.FC<PlayerReportModalProps> = ({
  open,
  onClose,
  user,
  playerName,
  currentArea,
  onEnsureAuth,
}) => {
  const [category, setCategory] = useState<FeedbackReportCategory>('bug');
  const [gameArea, setGameArea] = useState<AdminActiveArea>(currentArea);
  const [reportedUid, setReportedUid] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await onEnsureAuth();
      }
      if (!activeUser) {
        throw new Error('Could not establish a session to send this report.');
      }
      const id = await submitFeedbackReport({
        user: activeUser,
        reporterName: playerName || 'Player',
        reportedUid,
        category,
        gameArea,
        subject,
        message,
      });
      setSubmittedId(id);
      setSubject('');
      setMessage('');
      setReportedUid('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send report.');
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    setSubmittedId(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-report-title"
        className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161614] p-6 shadow-xl space-y-5 my-auto animate-chess-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-stone-200/80 dark:border-stone-800 pb-3.5">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2
              id="player-report-title"
              className="font-display text-base font-bold text-stone-900 dark:text-stone-100"
            >
              Report a Bug or Player
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedId ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Report Received
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Your note (<span className="font-mono font-semibold">{submittedId}</span>) was delivered straight to the SquareEight Admin Inbox.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-2.5 px-4 text-xs font-semibold text-white transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-stone-100 dark:bg-stone-900 p-1">
              {(
                [
                  { id: 'bug', label: 'Bug Report' },
                  { id: 'player', label: 'Player Issue' },
                  { id: 'suggestion', label: 'Idea' },
                ] as { id: FeedbackReportCategory; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`rounded-md py-1.5 font-semibold transition-colors ${
                    category === item.id
                      ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-stone-700 dark:text-stone-300">
                Game / Area
              </label>
              <select
                value={gameArea}
                onChange={(e) => setGameArea(e.target.value as AdminActiveArea)}
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              >
                {AREA_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {category === 'player' && (
              <div className="space-y-1.5">
                <label className="block font-semibold text-stone-700 dark:text-stone-300">
                  Player Name or Room ID (Optional)
                </label>
                <input
                  type="text"
                  value={reportedUid}
                  maxLength={64}
                  onChange={(e) => setReportedUid(e.target.value)}
                  placeholder="Room code or player nickname / UID"
                  className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-semibold text-stone-700 dark:text-stone-300">
                Summary
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={80}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Short title (e.g. Board didn't sync after castle)"
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-stone-700 dark:text-stone-300">
                Details
              </label>
              <textarea
                required
                rows={4}
                minLength={5}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe what happened or what should be fixed..."
                className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-1 focus:ring-emerald-600 resize-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-2.5 px-4 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Send to Admin Inbox</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
