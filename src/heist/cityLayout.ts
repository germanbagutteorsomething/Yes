import type {
  HeistSiteDefinition,
  HeistVehicleId,
  PayNSpraySite,
} from '../types/heist';

export type BuildingVisualStyle =
  | 'skyscraper'
  | 'bank'
  | 'casino'
  | 'container'
  | 'low-cover'
  | 'warehouse';

export interface CityBuilding {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  colorHex: number;
  accentHex: number;
  hasCrown: boolean;
  style: BuildingVisualStyle;
  blocksBulletsAboveLowCover: boolean;
}

export interface StreetLamp {
  x: number;
  z: number;
  rotY: number;
}

export interface ParkedCarSpawn {
  x: number;
  z: number;
  yaw: number;
  kind: HeistVehicleId;
  colorHex: number;
}

export interface ParkTreeSpawn {
  x: number;
  z: number;
  scale: number;
}

export interface ExplosiveBarrelSpawn {
  id: string;
  x: number;
  z: number;
}

export interface StuntRampSpawn {
  id: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  length: number;
  height: number;
}

export interface EscapeBoatSite {
  dockX: number;
  dockZ: number;
  boatX: number;
  boatZ: number;
  yaw: number;
}

export interface BlackMarketVanSite {
  x: number;
  z: number;
  yaw: number;
}

// City runs from -136 to +136 in X and Z (East edge x > 136 is Metro Harbor ocean).
// Wide avenues sit cleanly at [-116, -58, 0, +58, +116] (~16m corridor width, exact 58m grid spacing).
export const CITY_HALF_BOUND = 136;
export const STREET_COORDS = [-116, -58, 0, 58, 116] as const;
export const BLOCK_CENTERS = [-87, -29, 29, 87] as const;
export const METRO_LOOP_HALF = 50.5;
export const METRO_TRACK_Y = 6.9;

const SKYSCRAPER_PALETTE = [0x1b263b, 0x223047, 0x2a273e, 0x1d2d3d, 0x2e2f42];
const ACCENT_PALETTE = [0x38bdf8, 0xfbbf24, 0xf43f5e, 0x34d399, 0xa855f7];
const CONTAINER_COLORS = [0xb91c1c, 0x0369a1, 0x047857, 0xd97706, 0x4338ca];

function seeded(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function generateCityLayout(): {
  buildings: CityBuilding[];
  lamps: StreetLamp[];
  heistSites: HeistSiteDefinition[];
  payNSprays: PayNSpraySite[];
  parkedCars: ParkedCarSpawn[];
  trees: ParkTreeSpawn[];
  barrels: ExplosiveBarrelSpawn[];
  stuntRamps: StuntRampSpawn[];
  escapeBoat: EscapeBoatSite;
  blackMarketVan: BlackMarketVanSite;
} {
  const buildings: CityBuilding[] = [];
  const trees: ParkTreeSpawn[] = [];
  let idx = 0;

  const pushBox = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    colorHex: number,
    accentHex: number,
    style: BuildingVisualStyle,
    hasCrown = false
  ) => {
    idx += 1;
    buildings.push({
      id: `b-${idx}`,
      x,
      z,
      w,
      d,
      h,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      colorHex,
      accentHex,
      hasCrown,
      style,
      blocksBulletsAboveLowCover: h >= 1.75,
    });
  };

  for (let gx = 0; gx < BLOCK_CENTERS.length; gx++) {
    for (let gz = 0; gz < BLOCK_CENTERS.length; gz++) {
      const bx = BLOCK_CENTERS[gx];
      const bz = BLOCK_CENTERS[gz];

      // District 1: Central Metro Park (blocks (-29, -29) and (29, -29))
      // Open tactical firefight park with stone cover planters, central pavilion pillars & trees
      if ((gx === 1 || gx === 2) && gz === 1) {
        // 4 waist-high stone planters per park block (h = 1.15m -> tactical cover!)
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            pushBox(
              bx + sx * 10.5,
              bz + sz * 10.5,
              5.6,
              2.2,
              1.15,
              0x475569,
              0x34d399,
              'low-cover',
              false
            );
          }
        }
        // Central park pavilion kiosk / monument
        pushBox(bx, bz, 4.2, 4.2, 4.8, 0x334155, 0x38bdf8, 'low-cover', false);

        // Trees around park edges
        for (const [tx, tz] of [
          [-15, -15],
          [15, -15],
          [-15, 15],
          [15, 15],
          [0, -15],
          [0, 15],
        ]) {
          trees.push({ x: bx + tx, z: bz + tz, scale: 0.9 + seeded(idx + tx * 3 + tz) * 0.45 });
        }
        continue;
      }

      // District 2: Harbor Container Yard (East edge gx === 3, gz === 1 or 2)
      if (gx === 3 && (gz === 1 || gz === 2)) {
        const containerOffsets = [
          { ox: -11, oz: -11, w: 7.4, d: 3.1, h: 2.9 },
          { ox: 8, oz: -12, w: 3.1, d: 7.4, h: 2.9 },
          { ox: -10, oz: 10, w: 7.4, d: 3.1, h: 5.6 }, // stacked 2 high!
          { ox: 10, oz: 9, w: 7.4, d: 3.1, h: 2.9 },
          { ox: 0, oz: -1, w: 6.4, d: 6.4, h: 7.5 }, // harbor crane control office
        ];
        for (let c = 0; c < containerOffsets.length; c++) {
          const s = containerOffsets[c];
          const isOffice = c === containerOffsets.length - 1;
          pushBox(
            bx + s.ox,
            bz + s.oz,
            s.w,
            s.d,
            s.h,
            isOffice ? 0x1e293b : CONTAINER_COLORS[(c + gz) % CONTAINER_COLORS.length],
            0xf59e0b,
            isOffice ? 'warehouse' : 'container',
            false
          );
        }
        continue;
      }

      // Landmark: Apex Reserve Bank (gx === 1, gz === 0 -> (-29, -87))
      if (gx === 1 && gz === 0) {
        pushBox(bx, bz - 4, 24, 18, 22, 0x263244, 0xfacc15, 'bank', true);
        // Bank front portico cover walls
        pushBox(bx - 8, bz + 12, 5.5, 2.2, 1.25, 0x475569, 0xfacc15, 'low-cover', false);
        pushBox(bx + 8, bz + 12, 5.5, 2.2, 1.25, 0x475569, 0xfacc15, 'low-cover', false);
        continue;
      }

      // Landmark: Eclipse Casino & Neon Strip (gx === 2, gz === 3 -> (29, 87))
      if (gx === 2 && gz === 3) {
        pushBox(bx, bz + 3, 25, 19, 19, 0x2b1d3d, 0xf43f5e, 'casino', true);
        pushBox(bx - 9, bz - 12, 5.5, 2.2, 1.25, 0x3f2e56, 0xc084fc, 'low-cover', false);
        pushBox(bx + 9, bz - 12, 5.5, 2.2, 1.25, 0x3f2e56, 0x38bdf8, 'low-cover', false);
        continue;
      }

      // Remaining city blocks: varied alleys, setbacks & skyline heights with walkable cut-throughs!
      const subLayout = (gx * 3 + gz * 2) % 3;
      const specs: Array<{ ox: number; oz: number; w: number; d: number; minH: number; maxH: number }> =
        subLayout === 0
          ? [
              { ox: -9.0, oz: -8.5, w: 14.5, d: 14.5, minH: 22, maxH: 46 },
              { ox: 9.5, oz: -8.0, w: 13.5, d: 15.0, minH: 14, maxH: 28 },
              { ox: -8.5, oz: 9.5, w: 15.0, d: 13.5, minH: 16, maxH: 34 },
              { ox: 9.5, oz: 9.5, w: 13.0, d: 13.0, minH: 11, maxH: 22 },
            ]
          : subLayout === 1
          ? [
              { ox: -9.0, oz: 0, w: 15.0, d: 30.0, minH: 24, maxH: 48 },
              { ox: 9.5, oz: -9.5, w: 13.5, d: 14.0, minH: 13, maxH: 26 },
              { ox: 9.5, oz: 9.5, w: 13.5, d: 14.0, minH: 16, maxH: 32 },
            ]
          : [
              { ox: 0, oz: -9.0, w: 30.0, d: 15.0, minH: 19, maxH: 39 },
              { ox: -9.5, oz: 9.5, w: 14.0, d: 13.5, minH: 12, maxH: 24 },
              { ox: 9.5, oz: 9.5, w: 14.0, d: 13.5, minH: 20, maxH: 37 },
            ];

      for (const s of specs) {
        const r1 = seeded((idx + 1) * 3.1);
        const r2 = seeded((idx + 1) * 7.7);
        const h = s.minH + r1 * (s.maxH - s.minH);
        const isNeonStrip = gz === 3;
        pushBox(
          bx + s.ox,
          bz + s.oz,
          s.w,
          s.d,
          h,
          SKYSCRAPER_PALETTE[Math.floor(r2 * SKYSCRAPER_PALETTE.length) % SKYSCRAPER_PALETTE.length],
          ACCENT_PALETTE[Math.floor(r1 * ACCENT_PALETTE.length) % ACCENT_PALETTE.length],
          isNeonStrip ? 'casino' : gx === 3 ? 'warehouse' : 'skyscraper',
          h > 29
        );
      }

      // Add a couple of roadside trees along residential/park avenues
      if (gz === 0 || gx === 0) {
        trees.push({ x: bx - 17.5, z: bz + 17.5, scale: 0.85 });
      }
    }
  }

  // Streetlamps along major avenues
  const lamps: StreetLamp[] = [];
  for (const sx of STREET_COORDS) {
    for (let z = -98; z <= 98; z += 46) {
      lamps.push({ x: sx + 7.4, z, rotY: Math.PI });
      lamps.push({ x: sx - 7.4, z: z + 20, rotY: 0 });
    }
  }

  // 8 Multi-Stage Heist Locations across distinct districts
  const heistSites: HeistSiteDefinition[] = [
    {
      id: 'apex-bank',
      name: 'Apex Reserve Bank',
      district: 'Financial Plaza',
      reward: 2200,
      captureSec: 3.4,
      x: -29,
      z: -58,
      accentHex: '#fbbf24',
      preferredKind: 'bank-heist',
    },
    {
      id: 'eclipse-casino',
      name: 'Eclipse Casino Vault',
      district: 'Neon Strip',
      reward: 3400,
      captureSec: 3.8,
      x: 29,
      z: 58,
      accentHex: '#c084fc',
      preferredKind: 'casino-vault',
    },
    {
      id: 'metro-station-west',
      name: 'Metro Express Rail Drop',
      district: 'Central Metro Park',
      reward: 2600,
      captureSec: 3.2,
      x: -58,
      z: 0,
      accentHex: '#38bdf8',
      preferredKind: 'metro-train',
    },
    {
      id: 'harbor-containers',
      name: 'Harbor Pier Vault',
      district: 'Waterfront Docks',
      reward: 2900,
      captureSec: 3.5,
      x: 116,
      z: 0,
      accentHex: '#f59e0b',
      preferredKind: 'bank-heist',
    },
    {
      id: 'convoy-intercept',
      name: 'Federal Bullion Convoy',
      district: 'Midtown Loop',
      reward: 3100,
      captureSec: 2.8,
      x: 58,
      z: -58,
      accentHex: '#facc15',
      preferredKind: 'armored-convoy',
    },
    {
      id: 'sterling-jewels',
      name: 'Sterling Diamond Exchange',
      district: 'Financial Plaza',
      reward: 2450,
      captureSec: 3.2,
      x: -58,
      z: -116,
      accentHex: '#22d3ee',
      preferredKind: 'bank-heist',
    },
    {
      id: 'neon-arcade',
      name: 'Cyber Arcade Safe',
      district: 'Neon Strip',
      reward: 1850,
      captureSec: 2.8,
      x: -58,
      z: 116,
      accentHex: '#34d399',
      preferredKind: 'casino-vault',
    },
    {
      id: 'metro-station-east',
      name: 'Eastside Metro Transfer',
      district: 'Central Metro Park',
      reward: 2750,
      captureSec: 3.2,
      x: 58,
      z: 0,
      accentHex: '#fb7185',
      preferredKind: 'metro-train',
    },
  ];

  // 2 Pay-n-Spray Garage Bays right on open avenues
  const payNSprays: PayNSpraySite[] = [
    { id: 'pns-west', name: 'Westside Pay-n-Spray', x: -87, z: 58, yaw: Math.PI / 2 },
    { id: 'pns-east', name: 'Harbor Pay-n-Spray', x: 58, z: -87, yaw: 0 },
  ];

  // Getaway cars parked cleanly along avenues & park plazas
  const parkedCars: ParkedCarSpawn[] = [
    { x: 6.2, z: 10.0, yaw: 0, kind: 'muscle', colorHex: 0xb91c1c },
    { x: -52.5, z: -18, yaw: Math.PI / 2, kind: 'coupe', colorHex: 0x0284c7 },
    { x: 52.5, z: 20, yaw: -Math.PI / 2, kind: 'armored', colorHex: 0x334155 },
    { x: -110.5, z: -48, yaw: 0, kind: 'muscle', colorHex: 0xd97706 },
    { x: 110.5, z: 24, yaw: Math.PI, kind: 'coupe', colorHex: 0x059669 },
    { x: 20, z: 110.5, yaw: Math.PI / 2, kind: 'muscle', colorHex: 0x7c3aed },
    { x: -24, z: -110.5, yaw: -Math.PI / 2, kind: 'coupe', colorHex: 0xe11d48 },
    { x: 110.5, z: -82, yaw: Math.PI, kind: 'armored', colorHex: 0x475569 },
  ];

  // Explosive red barrels placed near shootout arenas & harbor lanes
  const barrels: ExplosiveBarrelSpawn[] = [
    { id: 'bar-1', x: -18, z: -22 },
    { id: 'bar-2', x: 18, z: -22 },
    { id: 'bar-3', x: -38, z: -38 },
    { id: 'bar-4', x: 38, z: -38 },
    { id: 'bar-5', x: 74, z: -26 },
    { id: 'bar-6', x: 96, z: -18 },
    { id: 'bar-7', x: 76, z: 24 },
    { id: 'bar-8', x: 98, z: 36 },
    { id: 'bar-9', x: -29, z: -68 },
    { id: 'bar-10', x: 29, z: 68 },
    { id: 'bar-11', x: -66, z: 50 },
    { id: 'bar-12', x: 66, z: -50 },
    { id: 'bar-13', x: -108, z: 8 },
    { id: 'bar-14', x: 110, z: -8 },
  ];

  // 6 Stunt Jump Ramps placed cleanly on wide avenues & harbor lanes
  const stuntRamps: StuntRampSpawn[] = [
    { id: 'ramp-park-n', x: 0, z: -26, yaw: 0, width: 4.8, length: 8.5, height: 2.3 },
    { id: 'ramp-mid-e', x: 58, z: 24, yaw: Math.PI, width: 4.8, length: 8.5, height: 2.4 },
    { id: 'ramp-west-s', x: -58, z: 30, yaw: 0, width: 4.8, length: 8.5, height: 2.4 },
    { id: 'ramp-harbor', x: 116, z: -34, yaw: Math.PI / 2, width: 5.0, length: 9.0, height: 2.6 },
    { id: 'ramp-neon', x: 18, z: 116, yaw: -Math.PI / 2, width: 4.8, length: 8.5, height: 2.4 },
    { id: 'ramp-bank', x: -20, z: -116, yaw: Math.PI / 2, width: 4.8, length: 8.5, height: 2.3 },
  ];

  // East Harbor Extraction Speedboat Dock (High-risk +75% escape extraction!)
  const escapeBoat: EscapeBoatSite = {
    dockX: 132.5,
    dockZ: 16,
    boatX: 138.6,
    boatZ: 16,
    yaw: 0,
  };

  // Black Market Supply Van parked cleanly in Central Metro Park West shoulder
  const blackMarketVan: BlackMarketVanSite = {
    x: -47.5,
    z: -29,
    yaw: Math.PI / 2,
  };

  return {
    buildings,
    lamps,
    heistSites,
    payNSprays,
    parkedCars,
    trees,
    barrels,
    stuntRamps,
    escapeBoat,
    blackMarketVan,
  };
}

export function resolveCircleCityCollision(
  x: number,
  z: number,
  radius: number,
  buildings: CityBuilding[]
): { x: number; z: number; hit: boolean; hitNormalX: number; hitNormalZ: number } {
  let nx = x;
  let nz = z;
  let hit = false;
  let hitNormalX = 0;
  let hitNormalZ = 0;

  const limit = CITY_HALF_BOUND - radius;
  if (nx < -limit) {
    nx = -limit;
    hit = true;
    hitNormalX = 1;
  } else if (nx > limit) {
    nx = limit;
    hit = true;
    hitNormalX = -1;
  }
  if (nz < -limit) {
    nz = -limit;
    hit = true;
    hitNormalZ = 1;
  } else if (nz > limit) {
    nz = limit;
    hit = true;
    hitNormalZ = -1;
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (
      nx + radius < b.minX ||
      nx - radius > b.maxX ||
      nz + radius < b.minZ ||
      nz - radius > b.maxZ
    ) {
      continue;
    }

    const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      hit = true;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const ux = dx / dist;
        const uz = dz / dist;
        nx += ux * push;
        nz += uz * push;
        hitNormalX = ux;
        hitNormalZ = uz;
      } else {
        const penLeft = nx - b.minX;
        const penRight = b.maxX - nx;
        const penTop = nz - b.minZ;
        const penBottom = b.maxZ - nz;
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) {
          nx = b.minX - radius;
          hitNormalX = -1;
        } else if (minPen === penRight) {
          nx = b.maxX + radius;
          hitNormalX = 1;
        } else if (minPen === penTop) {
          nz = b.minZ - radius;
          hitNormalZ = -1;
        } else {
          nz = b.maxZ + radius;
          hitNormalZ = 1;
        }
      }
    }
  }

  return { x: nx, z: nz, hit, hitNormalX, hitNormalZ };
}

export function segmentIntersectsAabb(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  buildings: CityBuilding[],
  ignoreLowCover = false
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (ignoreLowCover && !b.blocksBulletsAboveLowCover) continue;
    let t0 = 0;
    let t1 = 1;
    const p = [-dx, dx, -dz, dz];
    const q = [x1 - b.minX, b.maxX - x1, z1 - b.minZ, b.maxZ - z1];
    let intersects = true;
    for (let k = 0; k < 4; k++) {
      if (Math.abs(p[k]) < 1e-6) {
        if (q[k] < 0) {
          intersects = false;
          break;
        }
      } else {
        const t = q[k] / p[k];
        if (p[k] < 0) {
          if (t > t1) {
            intersects = false;
            break;
          }
          if (t > t0) t0 = t;
        } else {
          if (t < t0) {
            intersects = false;
            break;
          }
          if (t < t1) t1 = t;
        }
      }
    }
    if (intersects && t0 <= t1) return true;
  }
  return false;
}

/**
 * Street-graph corner-aware steering waypoint for police vehicles.
 * When direct line-of-sight is blocked by a building, picks the clearest street intersection
 * along STREET_COORDS that makes maximum progress toward (toX, toZ).
 */
export function getStreetNavWaypoint(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  buildings: CityBuilding[]
): { x: number; z: number } {
  const distDirect = Math.hypot(toX - fromX, toZ - fromZ);
  if (distDirect < 12 || !segmentIntersectsAabb(fromX, fromZ, toX, toZ, buildings)) {
    return { x: toX, z: toZ };
  }

  let bestX = toX;
  let bestZ = toZ;
  let bestScore = Infinity;

  for (let ix = 0; ix < STREET_COORDS.length; ix++) {
    const nx = STREET_COORDS[ix];
    for (let iz = 0; iz < STREET_COORDS.length; iz++) {
      const nz = STREET_COORDS[iz];
      const dFrom = Math.hypot(nx - fromX, nz - fromZ);
      if (dFrom < 4.5 || dFrom > 96) continue;
      if (segmentIntersectsAabb(fromX, fromZ, nx, nz, buildings)) continue;

      const dTo = Math.hypot(toX - nx, toZ - nz);
      const clearToTarget = !segmentIntersectsAabb(nx, nz, toX, toZ, buildings) ? 0 : 28;
      const score = dFrom * 0.42 + dTo + clearToTarget;
      if (score < bestScore) {
        bestScore = score;
        bestX = nx;
        bestZ = nz;
      }
    }
  }

  return { x: bestX, z: bestZ };
}
