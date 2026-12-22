import type { PixelpfadBiome, PixelpfadPowerState } from '../types/pixelpfad';

export const TILE_SIZE = 32;

export interface BiomePalette {
  skyTop: string;
  skyBottom: string;
  farHill: string;
  midHill: string;
  nearBush: string;
  groundTop: string;
  groundTopHi: string;
  groundMid: string;
  groundDeep: string;
  groundSpeck: string;
  brickBase: string;
  brickLight: string;
  brickDark: string;
  pipeLight: string;
  pipeMid: string;
  pipeDark: string;
  cloud: string;
  cloudShade: string;
  platformTop: string;
  platformBody: string;
  metalBase: string;
  metalLight: string;
  metalDark: string;
  accentParticle: string;
}

export const BIOME_PALETTES: Record<PixelpfadBiome | 'bonus', BiomePalette> = {
  meadow: {
    skyTop: '#38A2E8',
    skyBottom: '#BCE8FA',
    farHill: '#76C1B8',
    midHill: '#46A46C',
    nearBush: '#2C8A4B',
    groundTop: '#49C24B',
    groundTopHi: '#85E86A',
    groundMid: '#A5673F',
    groundDeep: '#7A4728',
    groundSpeck: '#C98A5B',
    brickBase: '#B85A34',
    brickLight: '#E08657',
    brickDark: '#6B2D18',
    pipeLight: '#5DE06E',
    pipeMid: '#249E48',
    pipeDark: '#12592B',
    cloud: '#FFFFFF',
    cloudShade: '#CBE7F5',
    platformTop: '#F0B66E',
    platformBody: '#9A5B2C',
    metalBase: '#8793A2',
    metalLight: '#C8D3DF',
    metalDark: '#475569',
    accentParticle: '#D8F59A',
  },
  cave: {
    skyTop: '#151226',
    skyBottom: '#2B2246',
    farHill: '#241D3B',
    midHill: '#382B59',
    nearBush: '#4C366B',
    groundTop: '#9078B8',
    groundTopHi: '#C8B0EE',
    groundMid: '#4A3F60',
    groundDeep: '#2A233A',
    groundSpeck: '#6E5E8C',
    brickBase: '#6C5482',
    brickLight: '#9C80B8',
    brickDark: '#3A2B4A',
    pipeLight: '#45D9C8',
    pipeMid: '#1C8E87',
    pipeDark: '#0E4E4B',
    cloud: '#4A3D6B',
    cloudShade: '#2E2546',
    platformTop: '#C98448',
    platformBody: '#6E4224',
    metalBase: '#5F667C',
    metalLight: '#9AA3BC',
    metalDark: '#2F3447',
    accentParticle: '#FBBF24',
  },
  desert: {
    skyTop: '#E86A3B',
    skyBottom: '#FCE29B',
    farHill: '#E69B5C',
    midHill: '#D47B3D',
    nearBush: '#569E4E',
    groundTop: '#F6CA65',
    groundTopHi: '#FFF0A8',
    groundMid: '#D4923F',
    groundDeep: '#9C6226',
    groundSpeck: '#F0BA67',
    brickBase: '#C46D38',
    brickLight: '#E89B66',
    brickDark: '#753B1A',
    pipeLight: '#F0BD4F',
    pipeMid: '#B87E21',
    pipeDark: '#6B460F',
    cloud: '#FFF5DB',
    cloudShade: '#F2C98A',
    platformTop: '#E86A4E',
    platformBody: '#9E382A',
    metalBase: '#A88A6B',
    metalLight: '#DFC7AB',
    metalDark: '#5E4832',
    accentParticle: '#FDE68A',
  },
  ice: {
    skyTop: '#16355E',
    skyBottom: '#78C7EB',
    farHill: '#5897C4',
    midHill: '#92CCE8',
    nearBush: '#3B6F91',
    groundTop: '#F4FAFF',
    groundTopHi: '#FFFFFF',
    groundMid: '#8EC6E6',
    groundDeep: '#4B82AD',
    groundSpeck: '#CBE9FA',
    brickBase: '#639AC2',
    brickLight: '#AED8F2',
    brickDark: '#335E82',
    pipeLight: '#8CF0F7',
    pipeMid: '#2CA5BA',
    pipeDark: '#165D6E',
    cloud: '#F0F9FF',
    cloudShade: '#B6DCF2',
    platformTop: '#AEE8FA',
    platformBody: '#4B85B0',
    metalBase: '#7D9AB5',
    metalLight: '#C7E0F4',
    metalDark: '#3D5770',
    accentParticle: '#FFFFFF',
  },
  bonus: {
    skyTop: '#0E262E',
    skyBottom: '#194A4D',
    farHill: '#173A3D',
    midHill: '#1F5753',
    nearBush: '#2C7567',
    groundTop: '#F2C14E',
    groundTopHi: '#FFF2A6',
    groundMid: '#2B5B5C',
    groundDeep: '#18383A',
    groundSpeck: '#498A88',
    brickBase: '#A67A2E',
    brickLight: '#F2CE63',
    brickDark: '#5C4012',
    pipeLight: '#6FF2A8',
    pipeMid: '#249E66',
    pipeDark: '#105436',
    cloud: '#327874',
    cloudShade: '#1D4F4D',
    platformTop: '#FACC15',
    platformBody: '#92600A',
    metalBase: '#6B8285',
    metalLight: '#B0C7C9',
    metalDark: '#35484A',
    accentParticle: '#FDE047',
  },
};

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  colors: Record<string, string>,
  x: number,
  y: number,
  scale = 2,
  flipX = false
): void {
  const h = rows.length;
  const w = rows[0].length;
  const rx = Math.round(x);
  const ry = Math.round(y);
  for (let py = 0; py < h; py++) {
    const row = rows[py];
    for (let px = 0; px < w; px++) {
      const ch = row[flipX ? w - 1 - px : px];
      if (ch === '.' || ch === ' ') continue;
      const col = colors[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(rx + px * scale, ry + py * scale, scale, scale);
    }
  }
}

// Original Hero: LUMO (little forest explorer with turquoise/gold cap & flowing red scarf)
const LUMO_SMALL_IDLE = [
  '.....HHHHHH...',
  '....HHHHHHHHG.',
  '...HHTTTTTTTT.',
  '...BBBBBBBBB..',
  '...BSSKSKSSB..',
  '...BSSSSSSSB..',
  '....SSSMSSS...',
  '..RRRBBBBBRRR.',
  '.RR.BBWWBB.RR.',
  '....BBWWBB....',
  '...TTT..TTT...',
  '...TTT..TTT...',
  '...DDD..DDD...',
  '..DDDD..DDDD..',
];

const LUMO_SMALL_RUN1 = [
  '.....HHHHHH...',
  '....HHHHHHHHG.',
  '...HHTTTTTTTT.',
  '...BBBBBBBBB..',
  '...BSSKSKSSB..',
  '...BSSSSSSSB..',
  '....SSSMSSS...',
  '.RRRRBBBBBRR..',
  'RR..BBWWBB.R..',
  '....BBWWBB....',
  '..TTTT..TTTT..',
  '.TTT......TTT.',
  '.DDD......DDD.',
  'DDDD.......DD.',
];

const LUMO_SMALL_RUN2 = [
  '.....HHHHHH...',
  '....HHHHHHHHG.',
  '...HHTTTTTTTT.',
  '...BBBBBBBBB..',
  '...BSSKSKSSB..',
  '...BSSSSSSSB..',
  '....SSSMSSS...',
  '..RRRBBBBBRRR.',
  '...RBBWWBB....',
  '....BBWWBB....',
  '....TTTTTT....',
  '...TTT..TTT...',
  '...DDD..DDD...',
  '..DDDD..DDD...',
];

const LUMO_SMALL_JUMP = [
  '.....HHHHHH...',
  '....HHHHHHHHG.',
  '...HHTTTTTTTT.',
  '...BBBBBBBBB..',
  '...BSSKSKSSB..',
  '...BSSSSSSSB..',
  '....SSSMSSS...',
  'RRRRRBBBBBRR..',
  'R...BBWWBB.RR.',
  '....BBWWBB....',
  '..TTTT..TTT...',
  '.DDD......TTT.',
  '..........DDD.',
  '..........DDD.',
];

const LUMO_SMALL_HURT = [
  '.....HHHHHH...',
  '....HHHHHHHHG.',
  '...HHTTTTTTTT.',
  '...BBBBBBBBB..',
  '...BSSXSKSSB..',
  '...BSSSSSSSB..',
  '....SSOOOSS...',
  '..RRRBBBBBRRR.',
  '.RR.BBWWBB.RR.',
  '....BBWWBB....',
  '...TTT..TTT...',
  '..DDD....DDD..',
  '..DDD....DDD..',
  '..............',
];

const LUMO_BIG_EXTRA_ROWS = [
  '....BBBBBBBB..',
  '...BBBBWWBBBB.',
  '..BBBBWWWWBBBB',
];

function getLumoPalette(power: PixelpfadPowerState, starPhase: number): Record<string, string> {
  if (starPhase > 0) {
    const tints = [
      { h: '#FDE047', t: '#F59E0B', r: '#EF4444' },
      { h: '#67E8F9', t: '#0EA5E9', r: '#A855F7' },
      { h: '#86EFAC', t: '#10B981', r: '#EC4899' },
      { h: '#FDBA74', t: '#EA580C', r: '#FDE047' },
    ];
    const t = tints[Math.floor(starPhase) % tints.length];
    return {
      H: t.h,
      G: '#FFFFFF',
      T: t.t,
      B: '#1E293B',
      S: '#FCD5B5',
      K: '#0F172A',
      M: '#9A3412',
      R: t.r,
      W: '#FFFFFF',
      D: '#5C3317',
      X: '#EF4444',
      O: '#7F1D1D',
    };
  }
  if (power === 'ember') {
    return {
      H: '#FF6B2C',
      G: '#FFE066',
      T: '#C2410C',
      B: '#3B2820',
      S: '#FCD5B5',
      K: '#0F172A',
      M: '#9A3412',
      R: '#FACC15',
      W: '#FFFBEB',
      D: '#451A03',
      X: '#DC2626',
      O: '#7F1D1D',
    };
  }
  if (power === 'ice') {
    return {
      H: '#38BDF8',
      G: '#FFFFFF',
      T: '#0369A1',
      B: '#0C4A6E',
      S: '#FCD5B5',
      K: '#0F172A',
      M: '#9A3412',
      R: '#E0F2FE',
      W: '#F0F9FF',
      D: '#1E3A5F',
      X: '#DC2626',
      O: '#7F1D1D',
    };
  }
  return {
    H: power === 'big' ? '#14B8A6' : '#0EA5A4',
    G: '#FACC15',
    T: power === 'big' ? '#0F766E' : '#115E59',
    B: '#2E231D',
    S: '#FCD5B5',
    K: '#0F172A',
    M: '#9A3412',
    R: '#EF4444',
    W: power === 'big' ? '#FEF08A' : '#F8FAFC',
    D: '#5C3317',
    X: '#DC2626',
    O: '#7F1D1D',
  };
}

export function drawLumo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    power: PixelpfadPowerState;
    facing: -1 | 1;
    state: 'idle' | 'run' | 'jump' | 'fall' | 'die' | 'dash';
    animTime: number;
    starTimer: number;
    invulnTimer: number;
    deadAngle?: number;
    mega?: boolean;
    mini?: boolean;
    sizeScale?: number;
  }
): void {
  if (options.invulnTimer > 0 && options.state !== 'die' && Math.floor(options.invulnTimer * 18) % 2 === 0) {
    return;
  }

  let rows = LUMO_SMALL_IDLE;
  if (options.state === 'die') {
    rows = LUMO_SMALL_HURT;
  } else if (options.state === 'jump' || options.state === 'fall' || options.state === 'dash') {
    rows = LUMO_SMALL_JUMP;
  } else if (options.state === 'run') {
    const f = Math.floor(options.animTime * 11) % 4;
    rows = f === 0 ? LUMO_SMALL_RUN1 : f === 2 ? LUMO_SMALL_RUN2 : LUMO_SMALL_IDLE;
  }

  if (options.power !== 'small' && !options.mini && options.state !== 'die') {
    rows = [
      ...rows.slice(0, 7),
      ...LUMO_BIG_EXTRA_ROWS.slice(0, 2),
      ...rows.slice(7),
    ];
  }

  const palette = getLumoPalette(options.power, options.starTimer > 0 ? options.animTime * 14 : 0);
  const baseScale = options.sizeScale
    ? options.sizeScale
    : options.mega
    ? 3.7
    : options.mini
    ? 1.35
    : options.power === 'small'
    ? 2
    : 2.3;
  const scale = baseScale;
  const spriteW = rows[0].length * scale;
  const spriteH = rows.length * scale;

  ctx.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (options.state === 'die' && options.deadAngle) {
    ctx.translate(cx, cy);
    ctx.rotate(options.deadAngle);
    drawBitmap(ctx, rows, palette, -spriteW / 2, -spriteH / 2, scale, options.facing === -1);
  } else {
    // Subtle squash/stretch anchor at feet
    const drawX = cx - spriteW / 2;
    const drawY = y + h - spriteH + 1;
    // Soft ground shadow glow when star active
    if (options.starTimer > 0) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = palette.H;
      ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
      ctx.globalAlpha = 1;
    }
    // Dynamic fluttering scarf tail
    if (options.state === 'run' || options.state === 'dash' || options.state === 'jump') {
      const wave = Math.sin(options.animTime * 22) * 3;
      const tailX = options.facing === 1 ? drawX - 2 : drawX + spriteW - 4;
      const tailY = drawY + spriteH * 0.48 + wave * 0.5;
      ctx.fillStyle = palette.R;
      ctx.fillRect(Math.round(tailX), Math.round(tailY), 6, 4);
      ctx.fillRect(
        Math.round(tailX + (options.facing === 1 ? -4 : 4)),
        Math.round(tailY + 2 - wave * 0.4),
        5,
        3
      );
    }
    drawBitmap(ctx, rows, palette, drawX, drawY, scale, options.facing === -1);
  }
  ctx.restore();
}

// Enemies (100% original pixel bitmaps)
const SLIME_1 = [
  '....BBBBBB....',
  '..BBMMMMMMBB..',
  '.BMMLLMMLLMMB.',
  '.BMMLMMMMMLMB.',
  'BMMMKKMMKKMMMB',
  'BMMMKWMMKWMMMB',
  'BMMMMMMMMMMMMB',
  'BMMDDDDDDDDMMB',
  '.BDDDDDDDDDDB.',
  '..BBDD..DDBB..',
  '..FFFF..FFFF..',
];

const SLIME_2 = [
  '..............',
  '....BBBBBB....',
  '..BBMMMMMMBB..',
  '.BMMLLMMLLMMB.',
  'BMMMKKMMKKMMMB',
  'BMMMKWMMKWMMMB',
  'BMMMMMMMMMMMMB',
  'BMMDDDDDDDDMMB',
  'BBDDDDDDDDDDBB',
  '.BBBDD..DDBBB.',
  '.FFFF....FFFF.',
];

const SHELL_WALK = [
  '....BBBBBB....',
  '..BBCCCCCCBB..',
  '.BCCWWCCWWCCB.',
  '.BCCCCSSCCCCB.',
  'BCCCCSSSSCCCCB',
  'BDDDDDDDDDDDDB',
  '.BBDDKKKKDDBB.',
  '.SSSSWSSWSSSS.',
  '..FF......FF..',
];

const SHELL_TUCKED = [
  '..BBBBBBBBBB..',
  '.BCCCCCCCCCCB.',
  'BCCWWCCCCWWCCB',
  'BCCCCSSSSCCCCB',
  'BCCCCSSSSCCCCB',
  '.BDDDDDDDDDDB.',
  '..BBBBBBBBBB..',
];

const FLYER_1 = [
  'WW..........WW',
  '.WW..BBBB..WW.',
  '..WBBCCCCBBW..',
  '...BCCCCCCB...',
  '..BCCKCCKCCB..',
  '..BCCCCCCCCB..',
  '...BDDDDDDB...',
  '....BB..BB....',
];

const FLYER_2 = [
  '.....BBBB.....',
  '...BBCCCCBB...',
  '..BCCCCCCCCB..',
  'WWBCCKCCKCCBWW',
  'WWBCCCCCCCCBWW',
  '...BDDDDDDB...',
  '....BB..BB....',
  '..............',
];

const HOPPER_1 = [
  '..BB......BB..',
  '.BWWB.BB.BWWB.',
  '.BKKBCCCCBKKB.',
  '..BCCCCCCCCB..',
  '.BCCCCCCCCCCB.',
  'BCCCLLCCLLCCCB',
  '.BDDDDDDDDDDB.',
  '.BB..BBBB..BB.',
  'FF...FFFF...FF',
];

const SPIKY_1 = [
  '..S...SS...S..',
  '.SSS.SSSS.SSS.',
  '.BBBBBBBBBBBB.',
  'BCCCCCCCCCCCCB',
  'BCCKWCCCCWKCCB',
  'BCCCCCCCCCCCCB',
  'BDDDDDDDDDDDDB',
  '.BBDD....DDBB.',
  '.FF........FF.',
];

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  kind: 'slime' | 'shell' | 'flyer' | 'hopper' | 'spiky',
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    animTime: number;
    facing: -1 | 1;
    tucked?: boolean;
    squashed?: boolean;
    frozen?: boolean;
    biome: PixelpfadBiome;
  }
): void {
  const frame = options.frozen ? 0 : Math.floor(options.animTime * 6) % 2;
  const cx = x + w / 2;

  if (options.squashed) {
    ctx.save();
    const col = kind === 'shell' ? '#2563EB' : '#8B5CF6';
    ctx.fillStyle = '#1E1B2E';
    ctx.fillRect(Math.round(x), Math.round(y + h - 10), Math.round(w), 10);
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x + 2), Math.round(y + h - 8), Math.round(w - 4), 6);
    ctx.restore();
    return;
  }

  let rows = SLIME_1;
  let colors: Record<string, string> = {};
  let scale = 2.1;

  if (kind === 'slime') {
    rows = frame === 0 ? SLIME_1 : SLIME_2;
    colors =
      options.biome === 'ice'
        ? { B: '#1E3A5F', M: '#38BDF8', L: '#BAE6FD', D: '#0284C7', K: '#0F172A', W: '#FFFFFF', F: '#1E293B' }
        : options.biome === 'desert'
        ? { B: '#451A03', M: '#EA580C', L: '#FDBA74', D: '#9A3412', K: '#0F172A', W: '#FFFFFF', F: '#451A03' }
        : options.biome === 'cave'
        ? { B: '#2E1065', M: '#8B5CF6', L: '#DDD6FE', D: '#5B21B6', K: '#0F172A', W: '#FEF08A', F: '#1E1B4B' }
        : { B: '#3F2718', M: '#A855F7', L: '#E9D5FF', D: '#6B21A8', K: '#0F172A', W: '#FFFFFF', F: '#5C3317' };
  } else if (kind === 'shell') {
    rows = options.tucked ? SHELL_TUCKED : SHELL_WALK;
    colors = {
      B: '#1E293B',
      C: '#2563EB',
      W: '#93C5FD',
      S: '#FDE68A',
      D: '#1E3A8A',
      K: '#0F172A',
      F: '#EA580C',
    };
  } else if (kind === 'flyer') {
    rows = frame === 0 ? FLYER_1 : FLYER_2;
    colors =
      options.biome === 'cave'
        ? { B: '#1E1B2E', C: '#7E22CE', D: '#4C1D95', K: '#FDE047', W: '#A78BFA' }
        : { B: '#27272A', C: '#FACC15', D: '#18181B', K: '#0F172A', W: '#E0F2FE' };
  } else if (kind === 'hopper') {
    rows = HOPPER_1;
    colors =
      options.biome === 'ice'
        ? { B: '#1E3A5F', C: '#67E8F9', L: '#FFFFFF', D: '#0369A1', K: '#0F172A', W: '#F8FAFC', F: '#1E293B' }
        : { B: '#14532D', C: '#22C55E', L: '#BBF7D0', D: '#15803D', K: '#0F172A', W: '#FFFFFF', F: '#166534' };
  } else {
    rows = SPIKY_1;
    colors = {
      B: '#271216',
      C: '#DC2626',
      D: '#7F1D1D',
      S: '#FDE68A',
      K: '#0F172A',
      W: '#FFFFFF',
      F: '#3F2718',
    };
  }

  const sw = rows[0].length * scale;
  const sh = rows.length * scale;
  drawBitmap(ctx, rows, colors, cx - sw / 2, y + h - sh, scale, options.facing === -1);

  if (options.frozen) {
    ctx.save();
    ctx.fillStyle = 'rgba(125, 211, 252, 0.52)';
    ctx.fillRect(Math.round(x - 3), Math.round(y - 3), Math.round(w + 6), Math.round(h + 6));
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(x - 3), Math.round(y - 3), Math.round(w + 6), Math.round(h + 6));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(Math.round(x), Math.round(y), 6, 3);
    ctx.fillRect(Math.round(x), Math.round(y), 3, 7);
    ctx.restore();
  }
}

// Collectibles & Powerups
const COIN_FRAMES = [
  [
    '..YYYY..',
    '.YWWWWY.',
    'YWWYYWWY',
    'YWYAAYWY',
    'YWYAAYWY',
    'YWWYYWWY',
    '.YWWWWY.',
    '..YYYY..',
  ],
  [
    '..YYYY..',
    '.YWWAAY.',
    '.YWYAAY.',
    '.YWYAAY.',
    '.YWYAAY.',
    '.YWYAAY.',
    '.YWWAAY.',
    '..YYYY..',
  ],
  [
    '...YY...',
    '..YWWY..',
    '..YWWY..',
    '..YAAY..',
    '..YAAY..',
    '..YWWY..',
    '..YWWY..',
    '...YY...',
  ],
  [
    '..YYYY..',
    '.YAAWWY.',
    '.YAAYWY.',
    '.YAAYWY.',
    '.YAAYWY.',
    '.YAAYWY.',
    '.YAAWWY.',
    '..YYYY..',
  ],
];

export function drawCoin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  animTime: number,
  isBonus = false
): void {
  const idx = Math.floor(animTime * 8) % COIN_FRAMES.length;
  const rows = COIN_FRAMES[idx];
  const scale = size / 8;
  const bob = Math.sin(animTime * 5 + x * 0.04) * 2.5;
  drawBitmap(
    ctx,
    rows,
    isBonus
      ? { Y: '#B45309', W: '#FEF08A', A: '#F59E0B' }
      : { Y: '#CA8A04', W: '#FEF9C3', A: '#EAB308' },
    x,
    y + bob,
    scale
  );
}

// 6 original spotted pixel-art mushroom sprites
const MUSHROOM_SPRITE = [
  '...BBBBBB...',
  '.BBCCWWCCBB.',
  'BCWWCCCCWWCB',
  'BCCCCWWCCCCB',
  'BCCCWWWWCCCB',
  'BCCCCCCCCCCB',
  '.BBSSSSSSBB.',
  '..BSKSSKSB..',
  '..BSSSSSSB..',
  '...BBBBBB...',
];

const MUSHROOM_TALL_SPRITE = [
  '..BBBBBBBB..',
  '.BCCWWWWCCB.',
  'BCWWCCCCWWCB',
  'BCCCCWWCCCCB',
  'BCCCCCCCCCCB',
  'BBDDSSSSDD..',
  '..BSKSSKSB..',
  '..BSSSSSSB..',
  '..BSSSSSSB..',
  '...BBBBBB...',
];

const STAR_SPRITE = [
  '....YY....',
  '....YY....',
  '...YYYY...',
  'YYYYWWYYYY',
  '.YYKWWKYY.',
  '..YYYYYY..',
  '.YYY..YYY.',
  '.YY....YY.',
  'YY......YY',
];

const HEART_SPRITE = [
  '.RRR..RRR.',
  'RWRRRRRRRR',
  'RRRRRRRRRR',
  'RRRRRRRRRR',
  '.RRRRRRRR.',
  '..RRRRRR..',
  '...RRRR...',
  '....RR....',
];

export function drawPowerup(
  ctx: CanvasRenderingContext2D,
  kind: 'berry' | 'ember' | 'ice' | 'mega' | 'mini' | 'oneup' | 'jump' | 'magnet' | 'speed' | 'star' | 'heart',
  x: number,
  y: number,
  size: number,
  animTime: number
): void {
  const pulse = Math.sin(animTime * 8) * 1.5;
  if (kind === 'berry') {
    // Riesen-Pilz (klassischer rot-cremefarbener Wachstumspilz)
    drawBitmap(
      ctx,
      MUSHROOM_SPRITE,
      { B: '#451A03', C: '#EF4444', W: '#FEF3C7', S: '#FDE68A', K: '#1E293B' },
      x,
      y + pulse * 0.4,
      size / 12
    );
  } else if (kind === 'ember') {
    // Glut-Pilz (feuerorange-gelber Leuchtpilz)
    const flash = Math.floor(animTime * 10) % 2 === 0;
    drawBitmap(
      ctx,
      MUSHROOM_TALL_SPRITE,
      {
        B: '#431407',
        C: flash ? '#F97316' : '#EA580C',
        W: '#FEF08A',
        D: '#FB923C',
        S: '#FFFBEB',
        K: '#1E293B',
      },
      x,
      y + pulse * 0.5,
      size / 12
    );
  } else if (kind === 'ice') {
    // Eis-Pilz (frostig hellblau-weißer Kristallpilz)
    const flash = Math.floor(animTime * 9) % 2 === 0;
    drawBitmap(
      ctx,
      MUSHROOM_TALL_SPRITE,
      {
        B: '#0C4A6E',
        C: flash ? '#38BDF8' : '#0284C7',
        W: '#FFFFFF',
        D: '#BAE6FD',
        S: '#F0F9FF',
        K: '#0F172A',
      },
      x,
      y + pulse * 0.5,
      size / 12
    );
  } else if (kind === 'mega') {
    // Mega-Pilz (gold-oranger Giganten-Pilz)
    const flash = Math.floor(animTime * 12) % 2 === 0;
    const megaSize = size * 1.28;
    const off = (megaSize - size) / 2;
    drawBitmap(
      ctx,
      MUSHROOM_SPRITE,
      {
        B: '#451A03',
        C: flash ? '#F59E0B' : '#FACC15',
        W: '#EA580C',
        S: '#FEF3C7',
        K: '#1E293B',
      },
      x - off,
      y - off * 1.4 + pulse * 0.35,
      megaSize / 12
    );
  } else if (kind === 'mini') {
    // Mini-Pilz (winziger eisblauer Federpilz)
    const miniSize = size * 0.72;
    const off = (size - miniSize) / 2;
    drawBitmap(
      ctx,
      MUSHROOM_SPRITE,
      { B: '#1E3A8A', C: '#67E8F9', W: '#FFFFFF', S: '#F0F9FF', K: '#0F172A' },
      x + off,
      y + (size - miniSize) + pulse * 0.5,
      miniSize / 12
    );
  } else if (kind === 'oneup') {
    // 1-UP-Pilz (smaragdgrüner Glückspilz)
    drawBitmap(
      ctx,
      MUSHROOM_SPRITE,
      { B: '#052E16', C: '#22C55E', W: '#FFFFFF', S: '#FEF9C3', K: '#0F172A' },
      x,
      y + pulse * 0.4,
      size / 12
    );
  } else if (kind === 'jump') {
    // Sprung-Pilz (himmelblauer Federpilz für Doppelsprung)
    drawBitmap(
      ctx,
      MUSHROOM_TALL_SPRITE,
      { B: '#0C4A6E', C: '#0EA5E9', W: '#E0F2FE', D: '#38BDF8', S: '#F8FAFC', K: '#0F172A' },
      x,
      y + pulse * 0.6,
      size / 12
    );
  } else if (kind === 'magnet') {
    // Magnet-Pilz (violett-pinker Kristallpilz)
    const flash = Math.floor(animTime * 8) % 2 === 0;
    drawBitmap(
      ctx,
      MUSHROOM_SPRITE,
      {
        B: '#2E1065',
        C: flash ? '#A855F7' : '#C026D3',
        W: '#F5D0FE',
        S: '#F8FAFC',
        K: '#0F172A',
      },
      x,
      y + pulse * 0.5,
      size / 12
    );
  } else if (kind === 'speed') {
    // Turbo-Pilz (neongelber Blitzpilz)
    const flash = Math.floor(animTime * 14) % 2 === 0;
    drawBitmap(
      ctx,
      MUSHROOM_TALL_SPRITE,
      {
        B: '#365314',
        C: flash ? '#A3E635' : '#FACC15',
        W: '#FFFFFF',
        D: '#84CC16',
        S: '#FEFCE8',
        K: '#0F172A',
      },
      x,
      y + pulse * 0.5,
      size / 12
    );
  } else if (kind === 'star') {
    const flash = Math.floor(animTime * 14) % 2 === 0;
    drawBitmap(
      ctx,
      STAR_SPRITE,
      { Y: flash ? '#FDE047' : '#38BDF8', W: '#FFFFFF', K: '#0F172A' },
      x,
      y + pulse * 0.6,
      size / 10
    );
  } else {
    drawBitmap(
      ctx,
      HEART_SPRITE,
      { R: '#EF4444', W: '#FECACA' },
      x,
      y + pulse * 0.4,
      size / 10
    );
  }
}

export function drawTile(
  ctx: CanvasRenderingContext2D,
  ch: string,
  tx: number,
  ty: number,
  hasTopGround: boolean,
  palette: BiomePalette,
  biome: PixelpfadBiome | 'bonus',
  animTime: number,
  bumpOffsetY = 0
): void {
  const x = tx * TILE_SIZE;
  const y = ty * TILE_SIZE + bumpOffsetY;
  const s = TILE_SIZE;

  if (ch === '#') {
    ctx.fillStyle = palette.groundMid;
    ctx.fillRect(x, y, s, s);
    // Deep speckles
    ctx.fillStyle = palette.groundDeep;
    ctx.fillRect(x + 4, y + 18, 6, 4);
    ctx.fillRect(x + 18, y + 22, 8, 5);
    ctx.fillRect(x + 10, y + 27, 5, 3);
    ctx.fillStyle = palette.groundSpeck;
    ctx.fillRect(x + 14, y + 12, 4, 4);
    ctx.fillRect(x + 2, y + 26, 4, 3);

    if (!hasTopGround) {
      // Grass / snow / sand top crust
      ctx.fillStyle = palette.groundTop;
      ctx.fillRect(x, y, s, 9);
      ctx.fillStyle = palette.groundTopHi;
      ctx.fillRect(x, y, s, 3);
      // Hanging pixel tufts
      ctx.fillStyle = palette.groundTop;
      ctx.fillRect(x + 2, y + 9, 6, 4);
      ctx.fillRect(x + 12, y + 9, 5, 5);
      ctx.fillRect(x + 22, y + 9, 8, 3);
    }
    return;
  }

  if (ch === 'B') {
    ctx.fillStyle = palette.brickDark;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = palette.brickBase;
    ctx.fillRect(x + 1, y + 1, 14, 14);
    ctx.fillRect(x + 17, y + 1, 14, 14);
    ctx.fillRect(x - 0, y + 17, 7, 14);
    ctx.fillRect(x + 9, y + 17, 14, 14);
    ctx.fillRect(x + 25, y + 17, 7, 14);
    ctx.fillStyle = palette.brickLight;
    ctx.fillRect(x + 2, y + 2, 12, 2);
    ctx.fillRect(x + 18, y + 2, 12, 2);
    ctx.fillRect(x + 10, y + 18, 12, 2);
    return;
  }

  if (ch === 'M') {
    ctx.fillStyle = palette.metalDark;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = palette.metalBase;
    ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
    ctx.fillStyle = palette.metalLight;
    ctx.fillRect(x + 2, y + 2, s - 4, 3);
    ctx.fillRect(x + 2, y + 2, 3, s - 4);
    // Corner bolts
    ctx.fillStyle = palette.metalDark;
    ctx.fillRect(x + 5, y + 5, 3, 3);
    ctx.fillRect(x + s - 8, y + 5, 3, 3);
    ctx.fillRect(x + 5, y + s - 8, 3, 3);
    ctx.fillRect(x + s - 8, y + s - 8, 3, 3);
    return;
  }

  if (
    ch === 'Q' ||
    ch === 'P' ||
    ch === 'S' ||
    ch === 'H' ||
    ch === 'U' ||
    ch === 'V' ||
    ch === 'N' ||
    ch === 'Z' ||
    ch === 'O' ||
    ch === 'I' ||
    ch === 'L' ||
    ch === 'R'
  ) {
    const glow = 0.5 + 0.5 * Math.sin(animTime * 6);
    const blockBorder = '#78350F';
    const blockFill = glow > 0.5 ? '#FACC15' : '#F59E0B';
    const blockTopHi = '#FEF9C3';

    ctx.fillStyle = blockBorder;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = blockFill;
    ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
    ctx.fillStyle = blockTopHi;
    ctx.fillRect(x + 3, y + 3, s - 6, 3);
    // Corner rivets
    ctx.fillStyle = blockBorder;
    ctx.fillRect(x + 4, y + 4, 3, 3);
    ctx.fillRect(x + s - 7, y + 4, 3, 3);
    ctx.fillRect(x + 4, y + s - 7, 3, 3);
    ctx.fillRect(x + s - 7, y + s - 7, 3, 3);
    // Question mark pixel glyph
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 11, y + 7, 10, 3);
    ctx.fillRect(x + 18, y + 10, 4, 5);
    ctx.fillRect(x + 13, y + 14, 7, 3);
    ctx.fillRect(x + 13, y + 17, 4, 3);
    ctx.fillRect(x + 13, y + 22, 4, 3);
    // Subtle dark shadow on question mark
    ctx.fillStyle = blockBorder;
    ctx.fillRect(x + 14, y + 25, 4, 1);
    return;
  }

  if (ch === '=') {
    ctx.fillStyle = palette.platformBody;
    ctx.fillRect(x, y + 2, s, 10);
    ctx.fillStyle = palette.platformTop;
    ctx.fillRect(x, y, s, 5);
    ctx.fillStyle = '#00000033';
    ctx.fillRect(x + 8, y + 5, 2, 7);
    ctx.fillRect(x + 22, y + 5, 2, 7);
    return;
  }

  if (ch === 'T' || ch === 'W' || ch === 'E') {
    const isWarp = ch === 'W' || ch === 'E';
    const pl = isWarp ? '#4ADE80' : palette.pipeLight;
    const pm = isWarp ? '#16A34A' : palette.pipeMid;
    const pd = isWarp ? '#14532D' : palette.pipeDark;
    ctx.fillStyle = pd;
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = pm;
    ctx.fillRect(x + 2, y, s - 4, s);
    ctx.fillStyle = pl;
    ctx.fillRect(x + 5, y, 6, s);
    return;
  }

  if (ch === '^') {
    // Pixel spikes (or lava crystal tips in cave/icicles in ice)
    const baseCol = biome === 'ice' ? '#BAE6FD' : biome === 'cave' ? '#F97316' : '#CBD5E1';
    const edgeCol = biome === 'ice' ? '#0284C7' : biome === 'cave' ? '#7C2D12' : '#334155';
    for (let i = 0; i < 2; i++) {
      const sx = x + i * 16;
      ctx.fillStyle = edgeCol;
      ctx.fillRect(sx + 2, y + 24, 12, 8);
      ctx.fillRect(sx + 4, y + 18, 8, 6);
      ctx.fillRect(sx + 6, y + 12, 4, 6);
      ctx.fillStyle = baseCol;
      ctx.fillRect(sx + 4, y + 24, 8, 8);
      ctx.fillRect(sx + 6, y + 18, 4, 6);
      ctx.fillRect(sx + 7, y + 13, 2, 5);
    }
    return;
  }

  if (ch === 'J') {
    // Bouncy spring pad
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 4, y + 24, s - 8, 8);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x + 8, y + 14, 4, 10);
    ctx.fillRect(x + s - 12, y + 14, 4, 10);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(x + 2, y + 8, s - 4, 8);
    ctx.fillStyle = '#FECACA';
    ctx.fillRect(x + 4, y + 9, s - 8, 3);
    return;
  }
}

export function drawPipeCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  widthPx: number,
  isWarp: boolean,
  isExit: boolean,
  palette: BiomePalette,
  animTime: number
): void {
  const pl = isWarp ? '#86EFAC' : palette.pipeLight;
  const pm = isWarp ? '#16A34A' : palette.pipeMid;
  const pd = isWarp ? '#052E16' : palette.pipeDark;
  ctx.fillStyle = pd;
  ctx.fillRect(x - 4, y, widthPx + 8, 18);
  ctx.fillStyle = pm;
  ctx.fillRect(x - 2, y + 2, widthPx + 4, 14);
  ctx.fillStyle = pl;
  ctx.fillRect(x + 2, y + 2, 10, 14);
  ctx.fillStyle = '#FFFFFF55';
  ctx.fillRect(x, y + 2, widthPx, 2);

  // Pulsing down arrow signifier on warp pipes
  if (isWarp && !isExit) {
    const bob = Math.sin(animTime * 6) * 3;
    const ax = x + widthPx / 2;
    const ay = y - 18 + bob;
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(ax - 3, ay, 6, 7);
    ctx.fillRect(ax - 7, ay + 6, 14, 3);
    ctx.fillRect(ax - 4, ay + 9, 8, 3);
    ctx.fillRect(ax - 2, ay + 12, 4, 2);
  }
}

// Original horned spiked dragon-turtle boss (Glutpanzer)
const BOSS_WALK_1 = [
  '....HH....HH........',
  '...HYYH..HYYH.......',
  '..BSSSSSSSSSSB......',
  '.BSSWWSSSSWWSSB.....',
  '.BSSKWSSSSWKSSB.....',
  '.BSSSSSSSSSSSSB.....',
  '..BMMDDDDDDMMB..QQ..',
  '.BMMFFFFFFFMMB.QCCQ.',
  'BBCCCCCCCCCCCBQCCCCQ',
  'BCCCCCCCCCCCCBCCCCCB',
  'BCCCCWWCCCCCCBCCCCCB',
  'BCCCWWWWCCCCCBCCCCCB',
  '.BCCCCCCCCCCCBCCCCB.',
  '..BDDDCCCCDDDBCCCB..',
  '..BDD..BB..DDB......',
  '.BDDD..BB..DDDB.....',
  '.BBBB......BBBB.....',
];

const BOSS_ROAR = [
  '....HH....HH........',
  '...HYYH..HYYH.......',
  '..BSSSSSSSSSSB......',
  '.BSSKKSSSSKKSSB.....',
  '.BSSSSSSSSSSSSB.....',
  'BMMOOOOOOOOOOMMB....',
  'BMMOFFFFFFFFOMMBQQ..',
  '.BMMDDDDDDDDMMBQCCQ.',
  'BBCCCCCCCCCCCBQCCCCQ',
  'BCCCCCCCCCCCCBCCCCCB',
  'BCCCCWWCCCCCCBCCCCCB',
  'BCCCWWWWCCCCCBCCCCCB',
  '.BCCCCCCCCCCCBCCCCB.',
  '..BDDDCCCCDDDBCCCB..',
  '..BDD..BB..DDB......',
  '.BDDD......DDDB.....',
  '.BBBB......BBBB.....',
];

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    biome: PixelpfadBiome;
    facing: -1 | 1;
    animTime: number;
    roaring?: boolean;
    hurtFlash?: boolean;
  }
): void {
  const rows = options.roaring ? BOSS_ROAR : BOSS_WALK_1;
  const flashWhite = options.hurtFlash && Math.floor(options.animTime * 28) % 2 === 0;
  const colors: Record<string, string> = flashWhite
    ? {
        B: '#FFFFFF',
        C: '#FEF08A',
        W: '#FFFFFF',
        S: '#FFFFFF',
        D: '#FCA5A5',
        M: '#FFFFFF',
        F: '#FFFFFF',
        O: '#EF4444',
        K: '#0F172A',
        H: '#FFFFFF',
        Y: '#FEF08A',
        Q: '#FFFFFF',
      }
    : options.biome === 'cave'
    ? {
        B: '#1E0E0E',
        C: '#991B1B',
        W: '#FDBA74',
        S: '#DC2626',
        D: '#450A0A',
        M: '#7F1D1D',
        F: '#F97316',
        O: '#FEF08A',
        K: '#FDE047',
        H: '#FEF3C7',
        Y: '#F59E0B',
        Q: '#FDE047',
      }
    : options.biome === 'desert'
    ? {
        B: '#27140A',
        C: '#B45309',
        W: '#FEF3C7',
        S: '#D97706',
        D: '#78350F',
        M: '#92400E',
        F: '#FDE047',
        O: '#FB923C',
        K: '#0F172A',
        H: '#FFFBEB',
        Y: '#FACC15',
        Q: '#FEF08A',
      }
    : options.biome === 'ice'
    ? {
        B: '#082F49',
        C: '#0369A1',
        W: '#E0F2FE',
        S: '#38BDF8',
        D: '#0C4A6E',
        M: '#0284C7',
        F: '#7DD3FC',
        O: '#FFFFFF',
        K: '#FEF08A',
        H: '#FFFFFF',
        Y: '#BAE6FD',
        Q: '#E0F2FE',
      }
    : {
        B: '#0F2A18',
        C: '#15803D',
        W: '#FEF08A',
        S: '#22C55E',
        D: '#14532D',
        M: '#166534',
        F: '#F97316',
        O: '#FEF08A',
        K: '#DC2626',
        H: '#FEF3C7',
        Y: '#FACC15',
        Q: '#FDE047',
      };

  const scale = Math.max(2.6, Math.min(w / rows[0].length, h / rows.length) * 1.15);
  const sw = rows[0].length * scale;
  const sh = rows.length * scale;
  const bob = Math.sin(options.animTime * 8) * 2;
  drawBitmap(ctx, rows, colors, x + (w - sw) / 2, y + h - sh + bob, scale, options.facing === 1);
}

export function drawBossSwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  animTime: number,
  activated: boolean
): void {
  const pulse = Math.sin(animTime * 9) * 2;
  // Base pedestal
  ctx.fillStyle = '#334155';
  ctx.fillRect(x + 4, y + 22, 24, 10);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(x + 6, y + 20, 20, 4);
  if (!activated) {
    // Gleaming golden lever / axe head signifier
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x + 14, y - 4 + pulse, 4, 24);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + 6, y - 10 + pulse, 20, 12);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(x + 8, y - 8 + pulse, 10, 4);
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(x + 13, y - 6 + pulse, 6, 4);
  } else {
    // Triggered lowered lever
    ctx.fillStyle = '#64748B';
    ctx.fillRect(x + 14, y + 12, 12, 4);
  }
}
