import type { PoolBallState } from '../engine/onlinePoolService';

export interface TrickObstacle {
  kind: 'rect' | 'circle';
  x: number;
  y: number;
  w?: number;
  h?: number;
  r?: number;
  label?: string;
}

export interface PoolTrickShotPreset {
  id: string;
  title: string;
  subtitle: string;
  hint: string;
  parShots: number;
  balls: PoolBallState[];
  obstacles: TrickObstacle[];
}

export const POOL_TRICK_SHOTS: PoolTrickShotPreset[] = [
  {
    id: 'rail-bank-corner',
    title: '1. Rail Bank Corner',
    subtitle: 'Bank the 1-ball off the top cushion into the corner pocket.',
    hint: 'Hit slightly past center or bank off the top rail with medium power.',
    parShots: 1,
    balls: [
      { id: 0, x: 250, y: 265, vx: 0, vy: 0, potted: false },
      { id: 1, x: 560, y: 155, vx: 0, vy: 0, potted: false },
    ],
    obstacles: [
      { kind: 'rect', x: 400, y: 205, w: 120, h: 24, label: 'Blocker' },
    ],
  },
  {
    id: 'double-kiss-split',
    title: '2. Split The Twins',
    subtitle: 'Sink both red balls in one break-style carom or two clean shots.',
    hint: 'Aim straight between the 3 and 11 at 82% power with slight topspin.',
    parShots: 2,
    balls: [
      { id: 0, x: 240, y: 220, vx: 0, vy: 0, potted: false },
      { id: 3, x: 640, y: 196, vx: 0, vy: 0, potted: false },
      { id: 11, x: 640, y: 244, vx: 0, vy: 0, potted: false },
    ],
    obstacles: [],
  },
  {
    id: 'obstacle-carom',
    title: '3. Canyon Carom',
    subtitle: 'Thread the needle around twin steel bumpers to sink 2 & 8.',
    hint: 'Use right or left spin off the rail to curve into the lower pocket.',
    parShots: 2,
    balls: [
      { id: 0, x: 215, y: 220, vx: 0, vy: 0, potted: false },
      { id: 2, x: 485, y: 120, vx: 0, vy: 0, potted: false },
      { id: 8, x: 695, y: 315, vx: 0, vy: 0, potted: false },
    ],
    obstacles: [
      { kind: 'circle', x: 385, y: 220, r: 24 },
      { kind: 'circle', x: 565, y: 225, r: 24 },
    ],
  },
  {
    id: 'masse-swirl-cut',
    title: '4. Masse Swirl Cut',
    subtitle: 'Curve around the guard block with heavy cue English.',
    hint: 'Dial Top-Right or Bottom-Left English on the cue ball pad before striking.',
    parShots: 2,
    balls: [
      { id: 0, x: 260, y: 315, vx: 0, vy: 0, potted: false },
      { id: 6, x: 520, y: 170, vx: 0, vy: 0, potted: false },
      { id: 9, x: 710, y: 110, vx: 0, vy: 0, potted: false },
    ],
    obstacles: [
      { kind: 'rect', x: 350, y: 220, w: 32, h: 110, label: 'Guard' },
    ],
  },
  {
    id: 'three-rail-8ball',
    title: '5. Three-Ball Gauntlet',
    subtitle: 'Clear the 1, 5, and 8 around three staggered diamond bumpers.',
    hint: 'Set up your cue ball angle using Backspin Draw after sinking the 1-ball.',
    parShots: 3,
    balls: [
      { id: 0, x: 195, y: 220, vx: 0, vy: 0, potted: false },
      { id: 1, x: 430, y: 120, vx: 0, vy: 0, potted: false },
      { id: 5, x: 590, y: 310, vx: 0, vy: 0, potted: false },
      { id: 8, x: 745, y: 220, vx: 0, vy: 0, potted: false },
    ],
    obstacles: [
      { kind: 'circle', x: 345, y: 220, r: 20 },
      { kind: 'circle', x: 515, y: 195, r: 20 },
      { kind: 'circle', x: 660, y: 235, r: 20 },
    ],
  },
];
