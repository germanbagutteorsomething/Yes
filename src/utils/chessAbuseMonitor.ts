import { auth } from '../firebase';
import { submitFeedbackReport } from '../engine/adminService';

export type ChessAbuseCode =
  | 'illegal-move'
  | 'turn-skip-attempt'
  | 'clock-inflation'
  | 'fake-result'
  | 'forced-resign'
  | 'unilateral-draw'
  | 'premature-timeout'
  | 'out-of-pocket-drop'
  | 'tampered-room-state'
  | 'draw-offer-spam'
  | 'online-undo-attempt';

interface AbuseRule {
  label: string;
  threshold: number;
  windowMs: number;
  cooldownMs: number;
  severity: 'HIGH' | 'MEDIUM';
}

const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000;
const COOLDOWN_STORAGE_KEY = 'squareeight_chess_abuse_cd_v1';

const ABUSE_RULES: Record<ChessAbuseCode, AbuseRule> = {
  'illegal-move': {
    label: 'Illegal Move Attempt',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'turn-skip-attempt': {
    label: 'Turn-Skip Attempt',
    threshold: 3,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'MEDIUM',
  },
  'clock-inflation': {
    label: 'Clock Manipulation',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'fake-result': {
    label: 'Forged Match Result',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'forced-resign': {
    label: 'Forced Opponent Resign',
    threshold: 1,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'unilateral-draw': {
    label: 'Unilateral Draw Exploit',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'premature-timeout': {
    label: 'Premature Timeout Claim',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'out-of-pocket-drop': {
    label: 'Crazyhouse Pocket Exploit',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'tampered-room-state': {
    label: 'Tampered Online State',
    threshold: 1,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'HIGH',
  },
  'draw-offer-spam': {
    label: 'Draw Offer Spam',
    threshold: 5,
    windowMs: 30_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'MEDIUM',
  },
  'online-undo-attempt': {
    label: 'Online Undo Exploit',
    threshold: 2,
    windowMs: 60_000,
    cooldownMs: DEFAULT_COOLDOWN_MS,
    severity: 'MEDIUM',
  },
};

const eventBuckets = new Map<string, number[]>();
const memoryCooldowns = new Map<string, number>();

function loadStoredCooldowns(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

function saveStoredCooldown(key: string, ts: number): void {
  memoryCooldowns.set(key, ts);
  try {
    const current = loadStoredCooldowns();
    const cutoff = ts - 24 * 60 * 60 * 1000;
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(current)) {
      if (typeof v === 'number' && v >= cutoff) {
        cleaned[k] = v;
      }
    }
    cleaned[key] = ts;
    window.localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota/access errors
  }
}

function isCoolingDown(key: string, now: number, cooldownMs: number): boolean {
  const mem = memoryCooldowns.get(key) ?? 0;
  if (now - mem < cooldownMs) return true;
  const stored = loadStoredCooldowns()[key] ?? 0;
  if (now - stored < cooldownMs) {
    memoryCooldowns.set(key, stored);
    return true;
  }
  return false;
}

export interface ChessAbuseReportEvent {
  code: ChessAbuseCode;
  reportedUid?: string;
  reportedName?: string;
  gameId?: string;
  detail?: string;
}

/**
 * Tracks repeated Chess bug-abuse/exploit attempts within a sliding window.
 * Once the threshold is crossed, submits an immediate `[AUTO-ABUSE]` report
 * into Firestore `feedbackReports` so admins with `manageInbox` see it live.
 */
export function recordChessBugAbuseAttempt(event: ChessAbuseReportEvent): boolean {
  const user = auth.currentUser;
  if (!user) return false;

  const rule = ABUSE_RULES[event.code];
  const now = Date.now();
  const targetUid = (event.reportedUid || user.uid).slice(0, 128);
  const bucketKey = `${targetUid}:${event.code}`;

  const existing = eventBuckets.get(bucketKey) ?? [];
  const fresh = existing.filter((ts) => now - ts <= rule.windowMs);
  fresh.push(now);
  eventBuckets.set(bucketKey, fresh);

  if (fresh.length < rule.threshold) {
    return false;
  }

  if (isCoolingDown(bucketKey, now, rule.cooldownMs)) {
    return false;
  }

  saveStoredCooldown(bucketKey, now);

  const subject = `[AUTO-ABUSE] ${rule.severity}: ${rule.label}`.slice(0, 80);
  const parts = [
    `Automatische Meldung (Schach Bug-Abuse erkannt).`,
    `Typ: ${rule.label} (${event.code})`,
    `Treffer: ${fresh.length}x in ${Math.round(rule.windowMs / 1000)}s`,
    `Spieler: ${(event.reportedName || 'Player').slice(0, 32)} (${targetUid.slice(0, 12)})`,
  ];
  if (event.gameId) {
    parts.push(`Raum: ${event.gameId.slice(0, 32)}`);
  }
  if (event.detail) {
    parts.push(`Detail: ${event.detail.slice(0, 180)}`);
  }
  const message = parts.join('\n').slice(0, 500);

  void submitFeedbackReport({
    user,
    reporterName: (user.displayName || 'AutoGuard').slice(0, 40),
    reportedUid: targetUid,
    category: 'player',
    gameArea: 'chess',
    subject,
    message,
  }).catch(() => {
    // Never disrupt gameplay if offline or report rejected
  });

  return true;
}

/**
 * Helper used to verify whether an incoming online Chess move count / history is clean.
 */
export function buildNormalizedFenKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return `${parts[0] ?? ''} ${parts[1] ?? 'w'} ${parts[2] ?? '-'} ${parts[3] ?? '-'}`;
}
