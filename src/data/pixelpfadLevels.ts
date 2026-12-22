import type {
  CrumbleBlockDef,
  EnemySpawnDef,
  LevelZoneData,
  MovingPlatformDef,
  PixelpfadBiome,
  PixelpfadLevelDef,
  WarpDef,
} from '../types/pixelpfad';

const LEVEL_HEIGHT = 15; // 15 * 32 = 480px logical world height

class ZoneBuilder {
  private grid: string[][];
  public movingPlatforms: MovingPlatformDef[] = [];
  public crumbleBlocks: CrumbleBlockDef[] = [];
  public enemies: EnemySpawnDef[] = [];
  public warps: WarpDef[] = [];
  public spawnTx = 2;
  public spawnTy = 10;

  constructor(public readonly width: number, public readonly height = LEVEL_HEIGHT) {
    this.grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));
  }

  public set(tx: number, ty: number, ch: string): this {
    if (tx >= 0 && tx < this.width && ty >= 0 && ty < this.height) {
      this.grid[ty][tx] = ch;
    }
    return this;
  }

  public fill(tx: number, ty: number, w: number, h: number, ch: string): this {
    for (let y = ty; y < ty + h; y++) {
      for (let x = tx; x < tx + w; x++) {
        this.set(x, y, ch);
      }
    }
    return this;
  }

  public ground(fromTx: number, toTx: number, topTy = 12): this {
    for (let x = fromTx; x <= toTx; x++) {
      this.fill(x, topTy, 1, this.height - topTy, '#');
    }
    return this;
  }

  public ceiling(fromTx: number, toTx: number, bottomTy = 1): this {
    for (let x = fromTx; x <= toTx; x++) {
      this.fill(x, 0, 1, bottomTy + 1, '#');
    }
    return this;
  }

  public coinsArc(startTx: number, startTy: number, count: number, peakLift = 1.6, stepX = 1.2): this {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const lift = Math.sin(t * Math.PI) * peakLift;
      const cx = Math.round(startTx + i * stepX);
      const cy = Math.round(startTy - lift);
      this.set(cx, cy, 'C');
    }
    return this;
  }

  public coinsRow(tx: number, ty: number, count: number, ch: 'C' | 'G' = 'C'): this {
    for (let i = 0; i < count; i++) {
      this.set(tx + i, ty, ch);
    }
    return this;
  }

  public brickRow(tx: number, ty: number, pattern: string): this {
    for (let i = 0; i < pattern.length; i++) {
      const c = pattern[i];
      if (c !== '.' && c !== ' ') {
        this.set(tx + i, ty, c);
      }
    }
    return this;
  }

  public platform(tx: number, ty: number, w: number): this {
    return this.fill(tx, ty, w, 1, '=');
  }

  public stairs(baseTx: number, baseTy: number, steps: number, dir: 1 | -1 = 1, ch = 'M'): this {
    for (let i = 0; i < steps; i++) {
      const x = dir === 1 ? baseTx + i : baseTx - i;
      const h = i + 1;
      this.fill(x, baseTy - h + 1, 1, h, ch);
    }
    return this;
  }

  public pipe(
    tx: number,
    topTy: number,
    groundTy: number,
    warp?: Omit<WarpDef, 'tx' | 'ty' | 'widthTiles'>,
    isExit = false
  ): this {
    const ch = warp ? (isExit ? 'E' : 'W') : 'T';
    for (let y = topTy; y < groundTy; y++) {
      this.set(tx, y, ch);
      this.set(tx + 1, y, ch);
    }
    if (warp) {
      this.warps.push({
        tx,
        ty: topTy,
        widthTiles: 2,
        ...warp,
      });
    }
    return this;
  }

  public enemy(
    kind: EnemySpawnDef['kind'],
    tx: number,
    ty: number,
    patrolTiles = 4,
    dir: -1 | 1 = -1
  ): this {
    this.enemies.push({ kind, tx, ty, patrolTiles, dir });
    return this;
  }

  public movingPlat(
    tx: number,
    ty: number,
    widthTiles: number,
    axis: 'x' | 'y',
    rangeTiles: number,
    speed: number,
    phase = 0
  ): this {
    this.movingPlatforms.push({ tx, ty, widthTiles, axis, rangeTiles, speed, phase });
    return this;
  }

  public crumble(tx: number, ty: number, count = 1): this {
    for (let i = 0; i < count; i++) {
      this.crumbleBlocks.push({ tx: tx + i, ty });
    }
    return this;
  }

  public spikes(tx: number, ty: number, count: number): this {
    return this.fill(tx, ty, count, 1, '^');
  }

  public spring(tx: number, ty: number): this {
    return this.set(tx, ty, 'J');
  }

  public checkpoint(tx: number, groundTy = 12): this {
    return this.set(tx, groundTy - 1, 'K');
  }

  public flag(tx: number, groundTy = 12): this {
    return this.set(tx, groundTy - 1, 'F');
  }

  public build(): LevelZoneData {
    return {
      width: this.width,
      height: this.height,
      rows: this.grid.map((r) => r.join('')),
      movingPlatforms: this.movingPlatforms,
      crumbleBlocks: this.crumbleBlocks,
      enemies: this.enemies,
      warps: this.warps,
      spawnTx: this.spawnTx,
      spawnTy: this.spawnTy,
    };
  }
}

function buildBonusRoom(opts: {
  returnTx: number;
  returnTy: number;
  hasStar?: boolean;
  hasHeart?: boolean;
}): LevelZoneData {
  const b = new ZoneBuilder(28, LEVEL_HEIGHT);
  b.spawnTx = 2;
  b.spawnTy = 3;
  // Enclosed treasure chamber
  b.ground(0, 27, 12);
  b.fill(0, 0, 1, 15, '#');
  b.fill(27, 0, 1, 15, '#');
  b.ceiling(0, 27, 0);
  // Entry drop platform
  b.platform(1, 5, 4);
  // Stepping treasure shelves
  b.platform(6, 9, 5);
  b.coinsRow(6, 8, 5, 'G');
  b.platform(12, 6, 5);
  b.coinsRow(12, 5, 5, 'G');
  // Bottom treasure rows
  b.coinsRow(5, 11, 14, 'G');
  b.coinsRow(6, 10, 12, 'G');
  // Bonus blocks
  b.brickRow(10, 8, 'P');
  b.set(14, 8, 'O'); // Mega-Pilz im Bonusraum!
  if (opts.hasStar) b.set(14, 2, 'S');
  if (opts.hasHeart) b.set(18, 8, 'U'); // 1-UP-Pilz!
  // Exit pipe on the right returning to main level
  b.pipe(
    23,
    10,
    12,
    {
      targetZone: 'main',
      targetTx: opts.returnTx,
      targetTy: opts.returnTy,
    },
    true
  );
  // Floating step beside exit pipe
  b.platform(19, 10, 3);
  return b.build();
}

// =====================================================================
// WELT 1-1: SONNENWIESE (Graslandschaft)
// Classic welcoming introduction with coins, ?-blocks, slime & shell
// enemies, a springboard, moving platform, hidden bonus pipe, checkpoint & flag.
// =====================================================================
function buildMeadowLevel(): PixelpfadLevelDef {
  const z = new ZoneBuilder(156, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  // Left boundary wall
  z.fill(0, 0, 1, 15, '#');

  // Opening flat meadow
  z.ground(1, 24, 12);
  z.coinsArc(5, 10, 4, 1.5, 1.2);
  z.brickRow(10, 8, 'VR'); // Sprung-Pilz & garantierter Feuer-Pilz gleich am Start!
  z.brickRow(13, 8, 'BQPBQ');
  z.set(15, 4, 'O'); // Mega-Pilz über der Reihe!
  z.set(22, 8, 'L'); // Eis-Pilz zum Gegner-Einfrieren!
  z.enemy('slime', 17, 11, 4, -1);
  z.enemy('slime', 21, 11, 3, -1);

  // Small pipe hurdle & first gap
  z.pipe(20, 10, 12);
  // Gap 25..27 (3 tiles wide)
  z.coinsArc(25, 9, 3, 1.2, 1);

  // Section 2: Warp pipe bonus entrance + elevated ridge
  z.ground(28, 49, 12);
  // Hidden BONUS Warp Pipe at 31!
  z.pipe(31, 9, 12, { targetZone: 'bonus', targetTx: 2, targetTy: 2 });
  z.brickRow(30, 5, 'CGC');
  z.enemy('shell', 37, 11, 5, -1);
  z.brickRow(36, 8, 'BQNQB'); // Magnet-Pilz vor der Münz-Plattform!
  z.enemy('slime', 43, 11, 4, -1);
  z.platform(41, 9, 4);
  z.coinsRow(41, 8, 4, 'C');
  // Warp return lands safely at 46
  z.pipe(46, 10, 12);

  // Gap 50..53 with moving wooden platform
  z.ground(54, 72, 12);
  z.movingPlat(50, 10, 3, 'x', 2, 1.4, 0);
  z.coinsRow(50, 8, 3, 'C');
  // Raised hill with coin stash & ? powerup
  z.ground(57, 68, 10);
  z.brickRow(60, 6, 'QPQ');
  z.enemy('flyer', 62, 5, 5, -1);
  z.enemy('slime', 65, 9, 3, -1);
  z.coinsArc(70, 9, 3, 1.2, 1);

  // CHECKPOINT midway!
  z.ground(73, 86, 12);
  z.checkpoint(75, 12);
  z.brickRow(79, 8, 'U'); // 1-UP-Pilz direkt nach dem Checkpoint!
  z.set(81, 8, 'I'); // Mini-Pilz!
  z.enemy('slime', 82, 11, 3, -1);

  // Gap 87..89
  z.ground(90, 108, 12);
  z.spring(91, 11);
  z.platform(93, 6, 6);
  z.coinsRow(93, 5, 6, 'G');
  z.set(96, 3, 'S'); // Star power-up high road!
  z.brickRow(97, 9, 'BBQB');
  z.enemy('shell', 100, 11, 5, -1);
  z.enemy('slime', 104, 11, 3, -1);

  // Gap 109..112 with spikes pit below on solid stone? No, classic cliff gap + mid block
  z.ground(113, 128, 12);
  z.platform(109, 10, 3);
  z.coinsRow(109, 9, 3, 'C');
  z.enemy('flyer', 117, 7, 5, -1);
  z.enemy('hopper', 122, 11, 4, -1);
  z.brickRow(119, 8, 'BPBQB');

  // Final staircase & Goal Flag!
  z.ground(129, 155, 12);
  z.stairs(131, 11, 4, 1, 'M');
  z.coinsArc(135, 6, 4, 1.2, 1.1);
  z.fill(135, 8, 2, 4, 'M');
  z.enemy('slime', 140, 11, 3, -1);
  z.flag(145, 12);
  // Decorative finish castle wall / pillar
  z.fill(149, 9, 4, 3, 'M');
  z.set(150, 10, 'B');
  z.set(151, 10, 'B');
  z.fill(150, 7, 2, 2, 'M');

  const bonus = buildBonusRoom({ returnTx: 47, returnTy: 8, hasHeart: true });

  return {
    id: 'meadow-1',
    index: 0,
    worldLabel: '1-1',
    name: 'Sonnenwiese',
    subtitle: 'Grüne Hügel, Feder-Sprünge & geheimer Wiesentunnel',
    biome: 'meadow',
    timeLimitSec: 260,
    coinTarget: 25,
    difficulty: 'Leicht',
    accentHex: '#22C55E',
    main: z.build(),
    bonus,
  };
}

// =====================================================================
// WELT 2-1: BERNSTEINHÖHLE (Höhlen)
// Lantern-lit caverns, low ceilings, flying bats, spiky hedgehogs,
// crumble bridges, spring shafts & hidden crystal vault.
// =====================================================================
function buildCaveLevel(): PixelpfadLevelDef {
  const z = new ZoneBuilder(164, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  z.fill(0, 0, 1, 15, '#');
  z.ceiling(0, 163, 1);

  // Entry cavern
  z.ground(1, 22, 12);
  z.coinsRow(5, 10, 5, 'C');
  z.brickRow(11, 8, 'RPQ'); // Garantierter Feuer-Pilz & Power-up in der Höhle
  z.set(14, 8, 'I'); // Mini-Pilz!
  z.enemy('slime', 15, 11, 4, -1);
  z.enemy('flyer', 19, 6, 4, -1);

  // Spike trench with floating wooden bridges
  z.ground(23, 35, 13);
  z.spikes(24, 12, 10);
  z.platform(24, 10, 3);
  z.crumble(28, 10, 2);
  z.platform(31, 9, 4);
  z.coinsArc(26, 7, 5, 1.4, 1.3);

  // Mid cave pillar room + BONUS warp
  z.ground(36, 58, 12);
  z.pipe(39, 9, 12, { targetZone: 'bonus', targetTx: 2, targetTy: 2 });
  z.brickRow(43, 8, 'BBQBB');
  z.enemy('spiky', 46, 11, 5, -1);
  z.enemy('flyer', 50, 5, 5, -1);
  z.brickRow(49, 5, 'P');
  z.pipe(55, 10, 12);

  // Chasm with vertical moving platform
  z.movingPlat(60, 10, 3, 'y', 3, 1.6, 0);
  z.ground(64, 79, 12);
  z.coinsRow(66, 8, 4, 'C');
  z.enemy('shell', 70, 11, 5, -1);
  z.brickRow(69, 8, 'BQBQ');
  // Cave ceiling drops slightly for tense jump
  z.fill(72, 2, 4, 2, '#');
  z.spikes(74, 11, 2);
  z.platform(74, 8, 3);

  // CHECKPOINT cavern
  z.ground(80, 94, 12);
  z.checkpoint(82, 12);
  z.set(85, 8, 'P'); // Ember power-up really shines vs spiky enemies!
  z.set(87, 8, 'O'); // Mega-Pilz!
  z.enemy('spiky', 88, 11, 4, -1);
  z.enemy('flyer', 91, 6, 4, -1);

  // Crumble bridge crossing
  z.crumble(96, 11, 2);
  z.coinsRow(96, 9, 2, 'C');
  z.crumble(100, 10, 2);
  z.coinsRow(100, 8, 2, 'C');
  z.movingPlat(104, 10, 3, 'x', 2, 1.8, 1.2);
  z.ground(109, 126, 12);
  z.spring(111, 11);
  z.platform(113, 5, 6);
  z.coinsRow(113, 4, 6, 'G');
  z.set(116, 2, 'S');
  z.enemy('hopper', 118, 11, 5, -1);
  z.enemy('spiky', 123, 11, 3, -1);

  // Lower tunnel obstacle
  z.ground(127, 139, 13);
  z.spikes(128, 12, 3);
  z.platform(128, 9, 4);
  z.spikes(134, 12, 3);
  z.platform(133, 8, 4);
  z.coinsArc(129, 6, 6, 1.3, 1.3);

  // Final climb & flag
  z.ground(140, 163, 12);
  z.stairs(142, 11, 4, 1, 'M');
  z.enemy('flyer', 148, 6, 4, -1);
  z.flag(153, 12);
  z.fill(157, 9, 4, 3, 'M');
  z.fill(158, 7, 2, 2, 'M');

  const bonus = buildBonusRoom({ returnTx: 56, returnTy: 8, hasStar: true });

  return {
    id: 'cave-1',
    index: 1,
    worldLabel: '2-1',
    name: 'Bernsteinhöhle',
    subtitle: 'Bröckelnde Brücken, Stachler & verborgene Kristallkammer',
    biome: 'cave',
    timeLimitSec: 270,
    coinTarget: 28,
    difficulty: 'Mittel',
    accentHex: '#A855F7',
    main: z.build(),
    bonus,
  };
}

// =====================================================================
// WELT 3-1: GOLDDÜNE (Wüste)
// Sunset dunes, sandstone ruins, wide moving platform canyons,
// leaping hoppers, spiky patrols & hidden treasure oasis.
// =====================================================================
function buildDesertLevel(): PixelpfadLevelDef {
  const z = new ZoneBuilder(172, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  z.fill(0, 0, 1, 15, '#');

  // Opening dune plaza
  z.ground(1, 20, 12);
  z.brickRow(8, 8, 'RBQPB'); // Garantierter Feuer-Pilz & Power-ups in der Wüste!
  z.set(12, 4, 'O'); // Mega-Pilz!
  z.coinsArc(4, 9, 4, 1.3, 1.1);
  z.enemy('hopper', 14, 11, 4, -1);
  z.enemy('slime', 18, 11, 3, -1);

  // Sandstone pyramid steps
  z.ground(21, 38, 12);
  z.stairs(22, 11, 3, 1, 'B');
  z.fill(25, 9, 3, 3, 'B');
  z.coinsRow(25, 7, 3, 'C');
  z.stairs(30, 11, 3, -1, 'B');
  z.enemy('shell', 34, 11, 4, -1);

  // Canyon gap with double moving platforms
  z.movingPlat(40, 10, 3, 'x', 2, 1.9, 0);
  z.movingPlat(46, 8, 3, 'y', 2, 1.6, 1.1);
  z.coinsRow(41, 8, 4, 'C');
  z.coinsRow(46, 6, 3, 'C');

  // Oasis ruins + BONUS warp pipe
  z.ground(50, 74, 12);
  z.pipe(53, 9, 12, { targetZone: 'bonus', targetTx: 2, targetTy: 2 });
  z.brickRow(58, 8, 'QQPQQ');
  z.enemy('spiky', 60, 11, 5, -1);
  z.enemy('flyer', 66, 5, 6, -1);
  z.set(63, 4, 'U'); // 1-UP-Pilz
  z.set(66, 8, 'L'); // Eis-Pilz
  z.set(68, 8, 'I'); // Mini-Pilz
  z.pipe(70, 10, 12);

  // Quick gap over spikes
  z.ground(75, 84, 13);
  z.spikes(76, 12, 7);
  z.crumble(77, 9, 2);
  z.crumble(81, 8, 2);
  z.coinsArc(77, 6, 5, 1.5, 1.1);

  // CHECKPOINT dune tower
  z.ground(85, 101, 12);
  z.checkpoint(87, 12);
  z.brickRow(91, 8, 'BPBQB');
  z.enemy('shell', 95, 11, 5, -1);
  z.enemy('hopper', 98, 11, 4, -1);

  // Spring skyway run
  z.ground(102, 114, 12);
  z.spring(103, 11);
  z.platform(106, 5, 7);
  z.coinsRow(106, 4, 7, 'G');
  z.set(110, 2, 'S');
  z.enemy('spiky', 108, 11, 5, -1);
  z.enemy('flyer', 114, 7, 5, -1);

  // Final desert gauntlet
  z.movingPlat(116, 10, 3, 'x', 2, 2.2, 0.5);
  z.crumble(122, 9, 2);
  z.ground(126, 146, 12);
  z.spikes(130, 11, 2);
  z.platform(129, 8, 4);
  z.enemy('hopper', 135, 11, 4, -1);
  z.enemy('shell', 140, 11, 4, -1);
  z.brickRow(136, 8, 'QBQPQ');

  // Sun-temple staircase & flag
  z.ground(147, 171, 12);
  z.stairs(149, 11, 5, 1, 'M');
  z.fill(154, 7, 2, 5, 'M');
  z.flag(161, 12);
  z.fill(165, 8, 4, 4, 'M');
  z.fill(166, 6, 2, 2, 'M');

  const bonus = buildBonusRoom({ returnTx: 71, returnTy: 8, hasStar: true, hasHeart: true });

  return {
    id: 'desert-1',
    index: 2,
    worldLabel: '3-1',
    name: 'Golddüne',
    subtitle: 'Sonnige Pyramiden, Treibsand-Sprünge & Schatz-Oase',
    biome: 'desert',
    timeLimitSec: 280,
    coinTarget: 32,
    difficulty: 'Knifflig',
    accentHex: '#F59E0B',
    main: z.build(),
    bonus,
  };
}

// =====================================================================
// WELT 4-1: FROSTGIPFEL (Eiswelt)
// Aurora night sky, falling snow, slippery ice momentum, fast moving
// floes, tough enemy combos & the grand finale summit flag!
// =====================================================================
function buildIceLevel(): PixelpfadLevelDef {
  const z = new ZoneBuilder(180, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  z.fill(0, 0, 1, 15, '#');

  // Icy start shelf
  z.ground(1, 21, 12);
  z.brickRow(7, 8, 'RLZ'); // Feuer-, Eis- & Turbo-Pilz!
  z.set(10, 8, 'O'); // Mega-Pilz!
  z.coinsArc(11, 9, 5, 1.4, 1.2);
  z.enemy('hopper', 14, 11, 4, -1);
  z.enemy('slime', 19, 11, 3, -1);

  // Ice floe hopping
  z.ground(22, 34, 13);
  z.spikes(23, 12, 10);
  z.platform(23, 10, 3);
  z.movingPlat(27, 9, 2, 'y', 2, 1.8, 0);
  z.platform(31, 8, 3);
  z.coinsRow(23, 8, 3, 'C');
  z.coinsRow(31, 6, 3, 'C');

  // Frost ridge + BONUS warp pipe
  z.ground(35, 58, 12);
  z.pipe(38, 9, 12, { targetZone: 'bonus', targetTx: 2, targetTy: 2 });
  z.enemy('shell', 43, 11, 5, -1);
  z.brickRow(44, 8, 'BQPBQ');
  z.enemy('spiky', 50, 11, 4, -1);
  z.enemy('flyer', 48, 4, 6, -1);
  z.pipe(54, 10, 12);

  // Slippery elevated ice bridges
  z.crumble(60, 10, 2);
  z.movingPlat(64, 10, 3, 'x', 3, 2.1, 0);
  z.coinsRow(64, 7, 5, 'C');
  z.crumble(71, 9, 2);

  // Mid summit CHECKPOINT
  z.ground(75, 93, 12);
  z.checkpoint(77, 12);
  z.set(81, 8, 'P');
  z.set(83, 8, 'U'); // 1-UP-Pilz
  z.set(85, 8, 'I'); // Mini-Pilz!
  z.enemy('hopper', 86, 11, 4, -1);
  z.enemy('flyer', 89, 5, 5, -1);

  // Dual tier ice canyon
  z.ground(94, 116, 12);
  z.spikes(97, 11, 3);
  z.platform(97, 8, 4);
  z.enemy('spiky', 103, 11, 4, -1);
  z.spring(107, 11);
  z.platform(109, 5, 6);
  z.coinsRow(109, 4, 6, 'G');
  z.set(112, 2, 'S');
  z.enemy('shell', 112, 11, 4, -1);

  // Fast crumbling ice run
  z.movingPlat(118, 10, 3, 'y', 2, 2.1, 0.7);
  z.crumble(123, 9, 2);
  z.crumble(127, 8, 2);
  z.coinsArc(120, 6, 8, 1.5, 1.1);
  z.movingPlat(131, 9, 3, 'x', 2, 2.3, 1.4);

  // Final blizzard fortress approach
  z.ground(136, 155, 12);
  z.enemy('spiky', 140, 11, 4, -1);
  z.enemy('hopper', 145, 11, 4, -1);
  z.enemy('flyer', 143, 6, 6, -1);
  z.brickRow(142, 8, 'BPBQB');
  z.spikes(149, 11, 2);
  z.platform(148, 8, 4);

  // Grand Finale staircase & Flag!
  z.ground(156, 179, 12);
  z.stairs(158, 11, 5, 1, 'M');
  z.fill(163, 7, 2, 5, 'M');
  z.coinsArc(165, 5, 4, 1.2, 1);
  z.flag(169, 12);
  z.fill(173, 7, 5, 5, 'M');
  z.fill(174, 5, 3, 2, 'M');
  z.set(175, 4, 'G');

  const bonus = buildBonusRoom({ returnTx: 55, returnTy: 8, hasStar: true, hasHeart: true });

  return {
    id: 'ice-1',
    index: 3,
    worldLabel: '4-1',
    name: 'Frostgipfel',
    subtitle: 'Polarlichter, rutschiges Eis & das große Gipfelfinale',
    biome: 'ice',
    timeLimitSec: 300,
    coinTarget: 35,
    difficulty: 'Experte',
    accentHex: '#38BDF8',
    main: z.build(),
    bonus,
  };
}

// =====================================================================
// HELPER BUILDERS: Stage x-2 (Extended Platforming) & Stage x-3 (BOSS!)
// =====================================================================
function buildMidStage(opts: {
  id: string;
  index: number;
  worldLabel: string;
  name: string;
  subtitle: string;
  biome: PixelpfadBiome;
  difficulty: PixelpfadLevelDef['difficulty'];
  accentHex: string;
  timeLimitSec: number;
  coinTarget: number;
  hasCeiling?: boolean;
  seed: number;
}): PixelpfadLevelDef {
  const z = new ZoneBuilder(172, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  z.fill(0, 0, 1, 15, '#');
  if (opts.hasCeiling) z.ceiling(0, 171, 1);

  // Start shelf with immediate Mario mushrooms
  z.ground(1, 20, 12);
  z.brickRow(7, 8, 'QRQL'); // Coin, garantierter Feuer-Pilz, Coin, Eis!
  z.set(12, 8, opts.seed % 2 === 0 ? 'V' : 'Z');
  z.coinsArc(4, 10, 4, 1.4, 1.2);
  z.enemy(opts.biome === 'ice' ? 'hopper' : 'slime', 15, 11, 4, -1);

  // Rhythm jump sequence
  z.ground(21, 31, 13);
  z.spikes(23, 12, 7);
  z.platform(23, 10, 3);
  z.movingPlat(27, 9, 2, 'y', 2, 1.7 + opts.seed * 0.15, 0);
  z.coinsRow(23, 8, 3, 'C');
  z.coinsRow(27, 6, 3, 'C');

  // Mid platform + hidden bonus warp pipe
  z.ground(32, 56, 12);
  z.pipe(35, 9, 12, { targetZone: 'bonus', targetTx: 2, targetTy: 2 });
  z.brickRow(40, 8, 'BNQOB'); // Brick, Magnet, Coin, Mega, Brick!
  z.enemy('shell', 44, 11, 5, -1);
  z.enemy('flyer', 48, 5, 5, -1);
  z.platform(46, 9, 4);
  z.coinsRow(46, 8, 4, 'G');
  z.pipe(52, 10, 12);

  // Crumble & moving platform canyon
  z.crumble(58, 10, 2);
  z.coinsRow(58, 8, 2, 'C');
  z.movingPlat(62, 9, 3, 'x', 2, 1.9 + opts.seed * 0.12, 0.4);
  z.crumble(67, 8, 2);
  z.coinsRow(67, 6, 2, 'G');

  // CHECKPOINT + Power-up refill
  z.ground(72, 88, 12);
  z.checkpoint(74, 12);
  z.brickRow(78, 8, 'UIP'); // 1-UP, Mini, Growth/Ember!
  z.enemy('spiky', 82, 11, 4, -1);
  z.enemy('hopper', 85, 11, 3, -1);

  // Springboard high skyway with Star
  z.ground(89, 114, 12);
  z.spring(91, 11);
  z.platform(93, 5, 8);
  z.coinsRow(93, 4, 8, 'G');
  z.set(97, 2, 'S');
  z.brickRow(98, 9, 'BQQPB');
  z.enemy('shell', 102, 11, 5, -1);
  z.enemy('flyer', 108, 6, 5, -1);

  // Escalating final gauntlet
  z.movingPlat(116, 10, 3, 'y', 2, 2.0, 0.9);
  z.crumble(121, 9, 2);
  z.ground(126, 146, 12);
  z.spikes(130, 11, 3);
  z.platform(129, 8, 5);
  z.brickRow(136, 8, 'QZQLB');
  z.enemy('spiky', 135, 11, 4, -1);
  z.enemy('hopper', 141, 11, 4, -1);

  // Flag finale
  z.ground(147, 171, 12);
  z.stairs(149, 11, 4, 1, 'M');
  z.fill(153, 8, 2, 4, 'M');
  z.coinsArc(155, 6, 4, 1.3, 1.0);
  z.flag(161, 12);
  z.fill(165, 8, 4, 4, 'M');
  z.fill(166, 6, 2, 2, 'M');

  const bonus = buildBonusRoom({ returnTx: 53, returnTy: 8, hasStar: true, hasHeart: true });

  return {
    id: opts.id,
    index: opts.index,
    worldLabel: opts.worldLabel,
    name: opts.name,
    subtitle: opts.subtitle,
    biome: opts.biome,
    timeLimitSec: opts.timeLimitSec,
    coinTarget: opts.coinTarget,
    difficulty: opts.difficulty,
    accentHex: opts.accentHex,
    main: z.build(),
    bonus,
  };
}

function buildBossStage(opts: {
  id: string;
  index: number;
  worldLabel: string;
  name: string;
  subtitle: string;
  biome: PixelpfadBiome;
  difficulty: PixelpfadLevelDef['difficulty'];
  accentHex: string;
  bossName: string;
  bossHp: number;
  timeLimitSec: number;
  coinTarget: number;
}): PixelpfadLevelDef {
  const z = new ZoneBuilder(120, LEVEL_HEIGHT);
  z.spawnTx = 2;
  z.spawnTy = 10;

  z.fill(0, 0, 1, 15, '#');
  z.ceiling(0, 119, 1);

  // Fortress approach corridor
  z.ground(1, 24, 12);
  z.coinsRow(5, 10, 5, 'C');
  z.brickRow(10, 8, 'QPQ'); // Starter Mushroom + Coin + Ember/Ice!
  z.set(14, 8, 'U'); // 1-UP before fortress hurdles
  z.enemy('slime', 17, 11, 4, -1);
  z.enemy('shell', 21, 11, 3, -1);

  // Short spike bridge over chasm
  z.crumble(26, 11, 2);
  z.movingPlat(30, 10, 3, 'x', 2, 1.9, 0);
  z.coinsRow(30, 8, 3, 'C');
  z.crumble(35, 10, 2);

  // Mid-fortress battleground
  z.ground(39, 60, 12);
  z.brickRow(43, 8, 'BLQOB'); // Ice, Coin, Mega-Pilz!
  z.enemy('spiky', 47, 11, 4, -1);
  z.enemy('flyer', 52, 6, 5, -1);
  z.spring(57, 11);
  z.platform(55, 7, 4);
  z.coinsRow(55, 6, 4, 'G');

  // PRE-BOSS CHECKPOINT & power-up supply
  z.ground(61, 74, 12);
  z.checkpoint(63, 12);
  z.brickRow(67, 8, 'RLV'); // Feuer-Pilz, Eis-Pilz, Sprung-Pilz vor dem Boss!
  z.set(71, 8, 'O'); // Optional Mega-Pilz for explosive boss fight!

  // BOSS ARENA BRIDGE (tx 75..98 over glowing/abyss pit!)
  z.fill(75, 11, 24, 1, 'M'); // Indestructible stone-iron boss bridge
  // Elevated helper ledges inside boss arena for dodging fire breath
  z.platform(79, 8, 4);
  z.platform(87, 8, 4);
  // Golden bridge-drop switch 'A' right after the bridge!
  z.ground(99, 119, 11);
  z.set(99, 10, 'A');
  z.coinsArc(101, 8, 4, 1.2, 1.1);
  z.flag(109, 11);
  // Boss fortress victory chamber wall
  z.fill(113, 6, 6, 5, 'M');
  z.set(115, 8, 'G');

  const bonus = buildBonusRoom({ returnTx: 45, returnTy: 8, hasStar: true, hasHeart: true });

  return {
    id: opts.id,
    index: opts.index,
    worldLabel: opts.worldLabel,
    name: opts.name,
    subtitle: opts.subtitle,
    biome: opts.biome,
    timeLimitSec: opts.timeLimitSec,
    coinTarget: opts.coinTarget,
    difficulty: opts.difficulty,
    accentHex: opts.accentHex,
    isBossLevel: true,
    bossName: opts.bossName,
    bossHp: opts.bossHp,
    main: z.build(),
    bonus,
  };
}

export const PIXELPFAD_LEVELS: PixelpfadLevelDef[] = [
  // ================= WELT 1: GRASLAND =================
  { ...buildMeadowLevel(), index: 0, worldLabel: '1-1' },
  buildMidStage({
    id: 'meadow-2',
    index: 1,
    worldLabel: '1-2',
    name: 'Moospfad',
    subtitle: 'Schwebende Brücken, Sprungfedern & geheime Münzkammer',
    biome: 'meadow',
    difficulty: 'Leicht',
    accentHex: '#22C55E',
    timeLimitSec: 265,
    coinTarget: 28,
    seed: 1,
  }),
  buildBossStage({
    id: 'meadow-3',
    index: 2,
    worldLabel: '1-3',
    name: 'Kronenfestung',
    subtitle: 'Boss-Meilenstein: Besiege den Kronen-Panzer oder drücke den Hebel!',
    biome: 'meadow',
    difficulty: 'Mittel',
    accentHex: '#16A34A',
    bossName: 'Kronen-Panzer',
    bossHp: 4,
    timeLimitSec: 240,
    coinTarget: 20,
  }),

  // ================= WELT 2: HÖHLE =================
  { ...buildCaveLevel(), index: 3, worldLabel: '2-1' },
  buildMidStage({
    id: 'cave-2',
    index: 4,
    worldLabel: '2-2',
    name: 'Kristallschacht',
    subtitle: 'Tiefe Schluchten, bröckelnde Stege & Eis-Power',
    biome: 'cave',
    difficulty: 'Mittel',
    accentHex: '#A855F7',
    timeLimitSec: 275,
    coinTarget: 30,
    hasCeiling: true,
    seed: 2,
  }),
  buildBossStage({
    id: 'cave-3',
    index: 5,
    worldLabel: '2-3',
    name: 'Lavakaverne',
    subtitle: 'Boss-Meilenstein: Stürze Magma-Panzer in den Abgrund!',
    biome: 'cave',
    difficulty: 'Knifflig',
    accentHex: '#9333EA',
    bossName: 'Magma-Panzer',
    bossHp: 5,
    timeLimitSec: 250,
    coinTarget: 22,
  }),

  // ================= WELT 3: WÜSTE =================
  { ...buildDesertLevel(), index: 6, worldLabel: '3-1' },
  buildMidStage({
    id: 'desert-2',
    index: 7,
    worldLabel: '3-2',
    name: 'Sandsturm-Ruinen',
    subtitle: 'Schnelle Plattformen, Hüpfer & Oasen-Schätze',
    biome: 'desert',
    difficulty: 'Knifflig',
    accentHex: '#F59E0B',
    timeLimitSec: 285,
    coinTarget: 32,
    seed: 3,
  }),
  buildBossStage({
    id: 'desert-3',
    index: 8,
    worldLabel: '3-3',
    name: 'Sonnentempel',
    subtitle: 'Boss-Meilenstein: Halte dem Feueratem von Dünen-Koloss stand!',
    biome: 'desert',
    difficulty: 'Knifflig',
    accentHex: '#D97706',
    bossName: 'Dünen-Koloss',
    bossHp: 6,
    timeLimitSec: 260,
    coinTarget: 24,
  }),

  // ================= WELT 4: EISWELT =================
  { ...buildIceLevel(), index: 9, worldLabel: '4-1' },
  buildMidStage({
    id: 'ice-2',
    index: 10,
    worldLabel: '4-2',
    name: 'Gletscherbrücke',
    subtitle: 'Rutschige Eispfade, Doppelsprünge & Turbo-Passagen',
    biome: 'ice',
    difficulty: 'Experte',
    accentHex: '#38BDF8',
    timeLimitSec: 295,
    coinTarget: 35,
    seed: 4,
  }),
  buildBossStage({
    id: 'ice-3',
    index: 11,
    worldLabel: '4-3',
    name: 'Eiszitadelle',
    subtitle: 'Großes Finale: Besiege den Frost-Titan auf der Hängebrücke!',
    biome: 'ice',
    difficulty: 'Experte',
    accentHex: '#0284C7',
    bossName: 'Frost-Titan',
    bossHp: 7,
    timeLimitSec: 280,
    coinTarget: 26,
  }),
];
