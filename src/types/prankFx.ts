import type { PlayerAlertRecord } from './admin';

export type PrankEffectId =
  | 'skull_666'
  | 'shadow_eyes'
  | 'phantom_clown'
  | 'cyber_breach'
  | 'spider_swarm'
  | 'fake_bsod'
  | 'mirror_flip'
  | 'disco_troll';

export interface PrankEffectDefinition {
  id: PrankEffectId;
  name: string;
  category: 'jumpscare' | 'prank';
  badge: string;
  defaultHeadline: string;
  defaultMessage: string;
  durationMs: number;
  accentClass: string;
  description: string;
}

export interface ActivePrankPayload {
  effectId: PrankEffectId;
  headline?: string;
  message?: string;
  sourceAlertId?: string;
}

export const PRANK_EFFECTS: PrankEffectDefinition[] = [
  {
    id: 'skull_666',
    name: 'Skull Error 666',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'SYSTEM ERROR 666',
    defaultMessage: 'YOUR SESSION HAS BEEN COMPROMISED',
    durationMs: 3000,
    accentClass: 'border-red-500/40 bg-red-950/30 text-red-400',
    description: 'Blood-red strobe, violent screen shake, lunging crimson skull & loud screech.',
  },
  {
    id: 'shadow_eyes',
    name: 'Shadow Stalker',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'DON’T LOOK BEHIND YOU',
    defaultMessage: 'SOMETHING IS WATCHING YOUR BOARD...',
    durationMs: 3200,
    accentClass: 'border-rose-500/40 bg-rose-950/30 text-rose-300',
    description: 'Pitch-black blackout with glowing predator eyes zooming right at the screen.',
  },
  {
    id: 'phantom_clown',
    name: 'Glitch Jester',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'WHY SO SERIOUS?',
    defaultMessage: 'HAHAHAHA! CHECKMATE IN YOUR NIGHTMARES',
    durationMs: 3200,
    accentClass: 'border-fuchsia-500/40 bg-fuchsia-950/30 text-fuchsia-300',
    description: 'Neon strobe jester face lunge with creepy carnival chord & horn scream.',
  },
  {
    id: 'spider_swarm',
    name: 'Spider Swarm',
    category: 'jumpscare',
    badge: 'Scare',
    defaultHeadline: 'ARACHNID BREACH',
    defaultMessage: 'CHECK UNDER YOUR KEYBOARD...',
    durationMs: 3600,
    accentClass: 'border-amber-500/40 bg-amber-950/30 text-amber-300',
    description: 'Swarm of spiders scurrying across the viewport plus a giant center pounce.',
  },
  {
    id: 'cyber_breach',
    name: 'Cyber Meltdown',
    category: 'prank',
    badge: 'Glitch',
    defaultHeadline: 'KERNEL OVERRIDE // 0xDEAD',
    defaultMessage: 'ALL PIECES CONVERTED TO CHAOS MODE',
    durationMs: 3400,
    accentClass: 'border-cyan-500/40 bg-cyan-950/30 text-cyan-300',
    description: 'RGB chromatic split, scanline static, screen quake & digital corruption.',
  },
  {
    id: 'fake_bsod',
    name: 'Fake Blue Screen',
    category: 'prank',
    badge: 'Prank',
    defaultHeadline: 'CRITICAL_CHECKMATE_OVERFLOW',
    defaultMessage: 'Your SquareEight session ran into a problem and needs to restart.',
    durationMs: 4600,
    accentClass: 'border-sky-500/40 bg-sky-950/30 text-sky-300',
    description: 'Classic blue crash screen counting to 100% before revealing the prank.',
  },
  {
    id: 'mirror_flip',
    name: 'Gravity Flip',
    category: 'prank',
    badge: 'Prank',
    defaultHeadline: 'GRAVITY INVERTED!',
    defaultMessage: 'WHO TURNED THE SCREEN UPSIDE DOWN?!',
    durationMs: 4000,
    accentClass: 'border-violet-500/40 bg-violet-950/30 text-violet-300',
    description: 'Upside-down dizzy screen flip with neon warp waves and reverse chime.',
  },
  {
    id: 'disco_troll',
    name: 'Troll Party Raid',
    category: 'prank',
    badge: 'Party',
    defaultHeadline: 'YOU JUST GOT PRANKED!',
    defaultMessage: 'CERTIFIED SQUAREEIGHT DISCO INVASION',
    durationMs: 3800,
    accentClass: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300',
    description: 'Hyper rainbow strobe, falling confetti storm & chaotic 8-bit fanfare.',
  },
];

export const VALID_PRANK_EFFECT_IDS = new Set<PrankEffectId>(
  PRANK_EFFECTS.map((e) => e.id)
);

export function getPrankEffectDef(effectId: PrankEffectId): PrankEffectDefinition {
  return PRANK_EFFECTS.find((e) => e.id === effectId) ?? PRANK_EFFECTS[0];
}

const FX_TITLE_REGEX = /^\[FX:([a-z0-9_]+)\]\s*(.*)$/i;

export function encodePrankEffectTitle(effectId: PrankEffectId, headline?: string): string {
  const def = getPrankEffectDef(effectId);
  const cleanHeadline = (headline ?? '').trim() || def.defaultHeadline;
  const prefix = `[FX:${effectId}] `;
  const maxBodyLen = Math.max(1, 80 - prefix.length);
  return `${prefix}${cleanHeadline.slice(0, maxBodyLen)}`.slice(0, 80);
}

export function parsePrankEffectFromAlert(
  alert: Pick<PlayerAlertRecord, 'id' | 'title' | 'message'>
): ActivePrankPayload | null {
  const match = alert.title.trim().match(FX_TITLE_REGEX);
  if (!match) return null;
  const rawId = match[1].toLowerCase() as PrankEffectId;
  if (!VALID_PRANK_EFFECT_IDS.has(rawId)) return null;
  const def = getPrankEffectDef(rawId);
  const headline = match[2]?.trim() || def.defaultHeadline;
  const message = alert.message.trim() || def.defaultMessage;
  return {
    effectId: rawId,
    headline,
    message,
    sourceAlertId: alert.id,
  };
}
