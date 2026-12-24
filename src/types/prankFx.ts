import type { PlayerAlertRecord } from './admin';

export type PrankEffectId =
  | 'skull_666'
  | 'shadow_eyes'
  | 'phantom_clown'
  | 'cyber_breach'
  | 'spider_swarm'
  | 'fake_bsod'
  | 'mirror_flip'
  | 'disco_troll'
  | 'blood_ghost'
  | 'cracked_glass'
  | 'demon_static'
  | 'siren_lockdown'
  | 'watcher_eyes'
  | 'weeping_doll'
  | 'checkmate_reaper'
  | 'fake_battery'
  | 'fake_update'
  | 'fake_wifi'
  | 'fake_chess_ban'
  | 'fake_jackpot'
  | 'matrix_rain'
  | 'rick_wave'
  | 'duck_invasion'
  | 'mosquito_buzz';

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
    id: 'blood_ghost',
    name: 'Screaming Banshee',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'FOUND YOU',
    defaultMessage: 'SHE HEARS EVERY MOVE YOU MAKE',
    durationMs: 3200,
    accentClass: 'border-red-400/40 bg-stone-950/60 text-red-200',
    description: 'Pale hollow-eyed wraith lunging from black fog with white flash & banshee shriek.',
  },
  {
    id: 'weeping_doll',
    name: 'Porcelain Nightmare',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'PLAY WITH ME',
    defaultMessage: 'DON’T TURN OFF THE LIGHTS TONIGHT',
    durationMs: 3400,
    accentClass: 'border-amber-300/40 bg-stone-950/60 text-amber-200',
    description: 'Cracked porcelain doll face with black tears, detuned music box & sudden shriek.',
  },
  {
    id: 'checkmate_reaper',
    name: 'Grim Reaper King',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'CHECKMATE // SOUL CLAIMED',
    defaultMessage: 'YOUR FINAL TURN HAS ENDED',
    durationMs: 3300,
    accentClass: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300',
    description: 'Hooded chess reaper with glowing eyes & crossed scythes, church bell & blade sting.',
  },
  {
    id: 'watcher_eyes',
    name: 'Thousand Eyes',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'WE ARE WATCHING',
    defaultMessage: 'EVERY EYE IN THE DARK JUST OPENED',
    durationMs: 3500,
    accentClass: 'border-rose-600/40 bg-black/70 text-rose-400',
    description: 'A swarm of blinking crimson eyes snapping open across the screen with heartbeat & hiss.',
  },
  {
    id: 'demon_static',
    name: 'Cursed VHS Tape',
    category: 'jumpscare',
    badge: 'Jumpscare',
    defaultHeadline: 'NO SIGNAL // PLAY ►',
    defaultMessage: 'REC 03:33:14 — TAPE CORRUPTED',
    durationMs: 3300,
    accentClass: 'border-stone-400/40 bg-zinc-950/70 text-zinc-200',
    description: 'Snowy VHS tracking static, horned silhouette flicker & harsh analog roar.',
  },
  {
    id: 'cracked_glass',
    name: 'Shattered Screen',
    category: 'jumpscare',
    badge: 'Scare',
    defaultHeadline: 'DISPLAY IMPACT DETECTED',
    defaultMessage: 'HAHA RELAX — YOUR SCREEN IS FINE!',
    durationMs: 3600,
    accentClass: 'border-sky-300/40 bg-slate-950/60 text-sky-200',
    description: 'Violent white flash, spiderweb glass shatter overlay, screen shake & breaking glass SFX.',
  },
  {
    id: 'siren_lockdown',
    name: 'Nuclear Alert 999',
    category: 'jumpscare',
    badge: 'Scare',
    defaultHeadline: 'EMERGENCY LOCKDOWN',
    defaultMessage: 'CORE BREACH IMMINENT — STAND BY',
    durationMs: 3900,
    accentClass: 'border-orange-500/40 bg-red-950/50 text-orange-300',
    description: 'Flashing amber-red alarm, pulsing countdown timer & loud air-raid klaxon siren.',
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
    id: 'fake_battery',
    name: '0% Battery Shutdown',
    category: 'prank',
    badge: 'Prank',
    defaultHeadline: 'Shutting down...',
    defaultMessage: 'Battery critically low (0%) — plug in immediately.',
    durationMs: 4200,
    accentClass: 'border-red-500/40 bg-neutral-950/70 text-red-400',
    description: 'Ultra-realistic dead battery shutdown screen that turns out to be a prank.',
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
  {
    id: 'fake_update',
    name: 'Windows 99% Update',
    category: 'prank',
    badge: 'Prank',
    defaultHeadline: 'Working on updates',
    defaultMessage: 'Don’t turn off your device. This will take a while.',
    durationMs: 4800,
    accentClass: 'border-sky-400/40 bg-sky-950/50 text-sky-200',
    description: 'Authentic update spinner stuck at 99% before jumping to 101% GOTCHA.',
  },
  {
    id: 'fake_wifi',
    name: 'No Internet Prank',
    category: 'prank',
    badge: 'Prank',
    defaultHeadline: 'No internet',
    defaultMessage: 'ERR_INTERNET_DISCONNECTED — Check your Wi-Fi router.',
    durationMs: 4200,
    accentClass: 'border-stone-400/40 bg-zinc-900/60 text-zinc-200',
    description: 'Convincing offline error page that flips into a Wi-Fi prank reveal.',
  },
  {
    id: 'fake_chess_ban',
    name: 'Fake Elo Reset 0',
    category: 'prank',
    badge: 'Troll',
    defaultHeadline: 'CHESS ELO SET TO 0',
    defaultMessage: 'PENALTY APPLIED — Too many illegal mouse slips detected.',
    durationMs: 4500,
    accentClass: 'border-rose-500/40 bg-rose-950/40 text-rose-300',
    description: 'Sneaky fake penalty screen claiming Elo dropped to 0, then reveals the joke.',
  },
  {
    id: 'fake_jackpot',
    name: 'Fake 1M XP Prize',
    category: 'prank',
    badge: 'Party',
    defaultHeadline: 'YOU WON 1,000,000 XP!',
    defaultMessage: 'Tap fast to claim your legendary SquareEight reward!',
    durationMs: 4500,
    accentClass: 'border-amber-400/40 bg-amber-950/40 text-amber-200',
    description: 'Shiny fake jackpot popup with fanfare that turns into a sad-trombone troll.',
  },
  {
    id: 'matrix_rain',
    name: 'Matrix Hacked',
    category: 'prank',
    badge: 'Glitch',
    defaultHeadline: 'WAKE UP, PLAYER',
    defaultMessage: '01001101 // THE SYSTEM HAS YOU NOW',
    durationMs: 4200,
    accentClass: 'border-emerald-400/40 bg-black/70 text-emerald-300',
    description: 'Cascading neon-green digital code rain with cyberpunk synth pulses.',
  },
  {
    id: 'rick_wave',
    name: 'Never Gonna Quit',
    category: 'prank',
    badge: 'Party',
    defaultHeadline: 'NEVER GONNA LOSE YOU',
    defaultMessage: 'CERTIFIED RETRO SYNTHWAVE TROLL ROLL',
    durationMs: 4400,
    accentClass: 'border-fuchsia-400/40 bg-fuchsia-950/40 text-fuchsia-200',
    description: 'Bouncing 80s disco stage with equalizer bars & catchy synth riff.',
  },
  {
    id: 'duck_invasion',
    name: 'Rubber Duck Raid',
    category: 'prank',
    badge: 'Party',
    defaultHeadline: 'QUACK ATTACK!',
    defaultMessage: 'A FLEET OF DUCKS HAS TAKEN OVER YOUR SCREEN',
    durationMs: 4000,
    accentClass: 'border-yellow-400/40 bg-yellow-950/35 text-yellow-200',
    description: 'Bouncing yellow rubber ducks invading everywhere with squeaky quack SFX.',
  },
  {
    id: 'mosquito_buzz',
    name: 'Phantom Mosquito',
    category: 'prank',
    badge: 'Troll',
    defaultHeadline: 'BZZZZZZZZZ...',
    defaultMessage: 'Try to swat it off your screen!',
    durationMs: 4600,
    accentClass: 'border-lime-400/40 bg-stone-950/50 text-lime-200',
    description: 'Annoying darting mosquito buzzing loudly across the entire viewport.',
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
