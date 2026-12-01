import * as THREE from 'three';
import type { DriftTrackDef, DriftTrackId, DriftTrackPoint } from '../types/drift';

export const DRIFT_TRACKS: DriftTrackDef[] = [
  {
    id: 'coastal-twilight',
    name: 'Pacific Coast GP',
    location: 'Big Sur, California',
    tagline: 'Rolling golden-hour ocean cliffs, coastal cypresses, and sweeping Pacific bends.',
    difficulty: 'Flow',
    biome: 'coastal',
    curbStyle: 'red-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 11.8,
    skyTop: '#0F172A',
    skyHorizon: '#EA580C',
    fogColor: '#4A2B36',
    groundColor: '#2E4030',
    accentHex: '#38BDF8',
    sunColor: '#FFD699',
    sunPos: [140, 95, -130],
    elevationWaves: [
      [1, 5.5, 0.2],
      [2, 2.4, 1.1],
    ],
    controlPoints: [
      [0, -118],
      [105, -112],
      [162, -38],
      [138, 58],
      [52, 102],
      [-55, 122],
      [-148, 70],
      [-155, -36],
      [-92, -106],
    ],
    boostPads: [0.05, 0.36, 0.72],
    apexZones: [0.18, 0.48, 0.84],
    nitroCells: [
      { t: 0.14, offset: -4.5 },
      { t: 0.3, offset: 4.5 },
      { t: 0.56, offset: -4.2 },
      { t: 0.78, offset: 4.2 },
    ],
  },
  {
    id: 'neon-canyon',
    name: 'Red Rock Canyon',
    location: 'Moab, Utah',
    tagline: 'Sandstone canyon ledges, natural stone arches, and rapid desert elevation plunges.',
    difficulty: 'Technical',
    biome: 'desert',
    curbStyle: 'yellow-black',
    laps: 3,
    roadHalfWidth: 11.0,
    skyTop: '#141B38',
    skyHorizon: '#C2410C',
    fogColor: '#4A2628',
    groundColor: '#6D3B26',
    accentHex: '#22D3EE',
    sunColor: '#FED7AA',
    sunPos: [-150, 105, -90],
    elevationWaves: [
      [1, 6.2, 0.0],
      [3, 2.6, 0.7],
    ],
    controlPoints: [
      [0, -130],
      [115, -124],
      [172, -45],
      [90, 4],
      [162, 90],
      [64, 146],
      [-58, 98],
      [-150, 130],
      [-176, 22],
      [-110, -64],
    ],
    boostPads: [0.04, 0.44, 0.8],
    apexZones: [0.22, 0.37, 0.68, 0.9],
    nitroCells: [
      { t: 0.16, offset: 4.0 },
      { t: 0.33, offset: -4.0 },
      { t: 0.58, offset: 4.2 },
      { t: 0.85, offset: -4.2 },
    ],
  },
  {
    id: 'alpine-switchbacks',
    name: 'Stelvio Alpine Pass',
    location: 'South Tyrol, Italy',
    tagline: 'High-altitude mountain climb through evergreen ridges and snowy switchbacks.',
    difficulty: 'Pro',
    biome: 'alpine',
    curbStyle: 'red-white',
    laps: 3,
    roadHalfWidth: 10.4,
    skyTop: '#0C4A6E',
    skyHorizon: '#BAE6FD',
    fogColor: '#64748B',
    groundColor: '#2E4637',
    accentHex: '#34D399',
    sunColor: '#FFF7E0',
    sunPos: [130, 185, -80],
    elevationWaves: [
      [1, 10.5, -0.3],
      [2, 3.2, 0.8],
    ],
    controlPoints: [
      [0, -140],
      [125, -138],
      [168, -62],
      [62, -20],
      [162, 48],
      [120, 134],
      [4, 88],
      [-110, 138],
      [-172, 58],
      [-88, -14],
      [-150, -94],
    ],
    boostPads: [0.06, 0.5, 0.86],
    apexZones: [0.2, 0.34, 0.58, 0.75, 0.92],
    nitroCells: [
      { t: 0.15, offset: -3.6 },
      { t: 0.39, offset: 3.8 },
      { t: 0.64, offset: -3.8 },
      { t: 0.81, offset: 3.6 },
    ],
  },
  {
    id: 'monaco-harbor',
    name: 'Riviera Harbor Street GP',
    location: 'Monte Carlo',
    tagline: 'Marina superyachts, climbing casino hills, and tight Mediterranean bayfront chicanes.',
    difficulty: 'Pro',
    biome: 'harbor',
    curbStyle: 'red-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 10.2,
    skyTop: '#0F172A',
    skyHorizon: '#F59E0B',
    fogColor: '#3B485C',
    groundColor: '#374151',
    accentHex: '#FBBF24',
    sunColor: '#FFE4B5',
    sunPos: [150, 120, 90],
    elevationWaves: [
      [1, 4.8, 0.5],
      [2, 2.2, -0.4],
    ],
    controlPoints: [
      [0, -144],
      [128, -142],
      [180, -76],
      [142, 10],
      [184, 96],
      [98, 148],
      [12, 102],
      [-98, 142],
      [-174, 76],
      [-134, -10],
      [-168, -92],
      [-92, -138],
    ],
    boostPads: [0.05, 0.42, 0.78],
    apexZones: [0.17, 0.35, 0.58, 0.85],
    nitroCells: [
      { t: 0.12, offset: 3.5 },
      { t: 0.29, offset: -3.5 },
      { t: 0.52, offset: 3.5 },
      { t: 0.72, offset: -3.5 },
    ],
  },
  {
    id: 'suzuka-crest',
    name: 'Suzuka Sakura Touge',
    location: 'Mie Prefecture, Japan',
    tagline: 'Flowing cherry-blossom hills, vermilion Torii arches, and Mt. Fuji horizon views.',
    difficulty: 'Technical',
    biome: 'sakura',
    curbStyle: 'green-white',
    laps: 3,
    roadHalfWidth: 11.2,
    skyTop: '#1E3A8A',
    skyHorizon: '#FDBA74',
    fogColor: '#7C5E6F',
    groundColor: '#314736',
    accentHex: '#F472B6',
    sunColor: '#FFF1D6',
    sunPos: [120, 155, -100],
    elevationWaves: [
      [1, 6.8, 0.15],
      [2, 2.8, 1.4],
    ],
    controlPoints: [
      [0, -148],
      [120, -142],
      [180, -72],
      [124, -14],
      [174, 58],
      [118, 138],
      [26, 112],
      [-68, 154],
      [-170, 96],
      [-178, -4],
      [-104, -56],
      [-148, -124],
    ],
    boostPads: [0.04, 0.48, 0.82],
    apexZones: [0.21, 0.39, 0.62, 0.88],
    nitroCells: [
      { t: 0.14, offset: -4.0 },
      { t: 0.33, offset: 4.0 },
      { t: 0.56, offset: -4.0 },
      { t: 0.76, offset: 4.0 },
    ],
  },
  {
    id: 'silverstone-wet',
    name: 'Silverstone Wet GP',
    location: 'Northamptonshire, UK',
    tagline: 'Damp reflective GP tarmac, sponsor overpass bridges, and flat-out Maggotts sweepers.',
    difficulty: 'Flow',
    biome: 'circuit',
    curbStyle: 'green-white',
    wetRoad: true,
    laps: 3,
    roadHalfWidth: 12.4,
    skyTop: '#1E293B',
    skyHorizon: '#94A3B8',
    fogColor: '#475569',
    groundColor: '#27422E',
    accentHex: '#10B981',
    sunColor: '#E2E8F0',
    sunPos: [-90, 180, -110],
    elevationWaves: [
      [1, 2.8, 0.4],
      [2, 1.4, -0.6],
    ],
    controlPoints: [
      [0, -152],
      [138, -150],
      [198, -80],
      [154, 16],
      [188, 112],
      [88, 158],
      [-10, 128],
      [-112, 158],
      [-188, 86],
      [-142, -10],
      [-182, -102],
      [-98, -146],
    ],
    boostPads: [0.05, 0.38, 0.68],
    apexZones: [0.19, 0.44, 0.72, 0.9],
    nitroCells: [
      { t: 0.15, offset: 4.6 },
      { t: 0.32, offset: -4.6 },
      { t: 0.6, offset: 4.6 },
      { t: 0.84, offset: -4.6 },
    ],
  },
  {
    id: 'nordic-fjords',
    name: 'Lofoten Glacier Ring',
    location: 'Nordland, Norway',
    tagline: 'Arctic coastal headland with granite sea cliffs, wind turbines, and aurora skies.',
    difficulty: 'Pro',
    biome: 'arctic',
    curbStyle: 'blue-white',
    wetRoad: true,
    hasWater: true,
    laps: 3,
    roadHalfWidth: 11.0,
    skyTop: '#042F2E',
    skyHorizon: '#2DD4BF',
    fogColor: '#134E4A',
    groundColor: '#CBD5E1',
    accentHex: '#2DD4BF',
    sunColor: '#CCFBF1',
    sunPos: [100, 125, -150],
    elevationWaves: [
      [1, 6.0, -0.2],
      [2, 2.5, 0.9],
    ],
    controlPoints: [
      [0, -138],
      [118, -132],
      [188, -46],
      [158, 72],
      [56, 148],
      [-46, 98],
      [-138, 142],
      [-188, 46],
      [-132, -56],
      [-86, -128],
    ],
    boostPads: [0.06, 0.45, 0.78],
    apexZones: [0.22, 0.48, 0.72, 0.9],
    nitroCells: [
      { t: 0.16, offset: -4.0 },
      { t: 0.36, offset: 4.0 },
      { t: 0.62, offset: -4.0 },
      { t: 0.85, offset: 4.0 },
    ],
  },
  {
    id: 'tokyo-expressway',
    name: 'Wangan Bay Expressway',
    location: 'Tokyo Bay, Japan',
    tagline: 'Midnight skyline expressway with cable-stayed bridge pylons and sweeping bay curves.',
    difficulty: 'Master',
    biome: 'city',
    curbStyle: 'yellow-black',
    wetRoad: true,
    hasWater: true,
    laps: 3,
    roadHalfWidth: 11.4,
    skyTop: '#020617',
    skyHorizon: '#1E1B4B',
    fogColor: '#0F172A',
    groundColor: '#141B29',
    accentHex: '#38BDF8',
    sunColor: '#93C5FD',
    sunPos: [-120, 140, 120],
    elevationWaves: [
      [1, 4.5, 0.0],
      [2, 2.4, 1.2],
    ],
    controlPoints: [
      [0, -162],
      [158, -160],
      [212, -86],
      [172, 20],
      [202, 122],
      [96, 168],
      [-26, 142],
      [-148, 156],
      [-208, 66],
      [-162, -36],
      [-192, -122],
      [-106, -156],
    ],
    boostPads: [0.04, 0.34, 0.66, 0.91],
    apexZones: [0.16, 0.4, 0.6, 0.78],
    nitroCells: [
      { t: 0.12, offset: 4.2 },
      { t: 0.28, offset: -4.2 },
      { t: 0.5, offset: 4.2 },
      { t: 0.72, offset: -4.2 },
      { t: 0.88, offset: 3.8 },
    ],
  },
  {
    id: 'spa-ardennes',
    name: 'Spa Ardennes Forest',
    location: 'Stavelot, Belgium',
    tagline: 'Dramatic Eau-Rouge hillside climbs through dense Ardennes pine forests and long straights.',
    difficulty: 'Master',
    biome: 'forest',
    curbStyle: 'yellow-black',
    wetRoad: true,
    laps: 3,
    roadHalfWidth: 11.4,
    skyTop: '#0F172A',
    skyHorizon: '#64748B',
    fogColor: '#334155',
    groundColor: '#1F3A26',
    accentHex: '#F59E0B',
    sunColor: '#FDE68A',
    sunPos: [145, 130, -100],
    elevationWaves: [
      [1, 9.6, -0.45],
      [2, 4.2, 0.3],
    ],
    controlPoints: [
      [0, -158],
      [148, -155],
      [198, -78],
      [130, -8],
      [195, 82],
      [105, 162],
      [-15, 118],
      [-125, 160],
      [-198, 68],
      [-145, -28],
      [-180, -112],
      [-92, -152],
    ],
    boostPads: [0.07, 0.39, 0.73],
    apexZones: [0.16, 0.33, 0.56, 0.81],
    nitroCells: [
      { t: 0.12, offset: -4.2 },
      { t: 0.28, offset: 4.2 },
      { t: 0.52, offset: -4.2 },
      { t: 0.76, offset: 4.2 },
    ],
  },
  {
    id: 'abu-dhabi-twilight',
    name: 'Yas Marina Dusk GP',
    location: 'Yas Island, UAE',
    tagline: 'Illuminated desert marina GP under violet twilight with palm boulevards and long straights.',
    difficulty: 'Technical',
    biome: 'harbor',
    curbStyle: 'blue-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 12.0,
    skyTop: '#1E1B4B',
    skyHorizon: '#DB2777',
    fogColor: '#3B1F47',
    groundColor: '#6B5335',
    accentHex: '#38BDF8',
    sunColor: '#FDBA74',
    sunPos: [-160, 88, -120],
    elevationWaves: [
      [1, 3.0, 0.1],
      [2, 1.8, -0.8],
    ],
    controlPoints: [
      [0, -150],
      [155, -148],
      [205, -60],
      [145, 25],
      [182, 118],
      [75, 152],
      [-35, 128],
      [-140, 150],
      [-196, 65],
      [-152, -32],
      [-182, -110],
      [-96, -146],
    ],
    boostPads: [0.05, 0.44, 0.76],
    apexZones: [0.19, 0.41, 0.65, 0.88],
    nitroCells: [
      { t: 0.14, offset: 4.4 },
      { t: 0.35, offset: -4.4 },
      { t: 0.58, offset: 4.4 },
      { t: 0.82, offset: -4.4 },
    ],
  },
  {
    id: 'amalfi-coast',
    name: 'Amalfi Cliffside Sprint',
    location: 'Campania, Italy',
    tagline: 'Sunlit Mediterranean sea cliffs, terraced villas, cypresses, and winding ocean hairpins.',
    difficulty: 'Pro',
    biome: 'mediterranean',
    curbStyle: 'red-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 10.6,
    skyTop: '#0369A1',
    skyHorizon: '#BAE6FD',
    fogColor: '#7DD3FC',
    groundColor: '#4A5D38',
    accentHex: '#F97316',
    sunColor: '#FFFBEB',
    sunPos: [140, 165, 95],
    elevationWaves: [
      [1, 7.2, 0.25],
      [3, 2.2, 0.6],
    ],
    controlPoints: [
      [0, -135],
      [112, -130],
      [172, -58],
      [118, 12],
      [168, 86],
      [76, 138],
      [-28, 96],
      [-122, 136],
      [-175, 48],
      [-128, -42],
      [-96, -122],
    ],
    boostPads: [0.06, 0.42, 0.78],
    apexZones: [0.18, 0.36, 0.61, 0.85],
    nitroCells: [
      { t: 0.14, offset: -3.8 },
      { t: 0.33, offset: 3.8 },
      { t: 0.55, offset: -3.8 },
      { t: 0.79, offset: 3.8 },
    ],
  },
  {
    id: 'monza-temple',
    name: 'Autodromo Monza Temple',
    location: 'Lombardy, Italy',
    tagline: 'Cathedral of pure speed with flat-out slipstream straights, chicanes, and Parabolica.',
    difficulty: 'Flow',
    biome: 'circuit',
    curbStyle: 'red-white',
    laps: 3,
    roadHalfWidth: 12.6,
    skyTop: '#1D4ED8',
    skyHorizon: '#FDE68A',
    fogColor: '#93A8C7',
    groundColor: '#2E4C2D',
    accentHex: '#EF4444',
    sunColor: '#FFF7D6',
    sunPos: [120, 175, -120],
    elevationWaves: [
      [1, 2.4, 0.0],
      [2, 1.2, 0.5],
    ],
    controlPoints: [
      [0, -162],
      [168, -162],
      [212, -96],
      [188, -12],
      [205, 86],
      [135, 155],
      [15, 158],
      [-125, 152],
      [-200, 88],
      [-175, -18],
      [-198, -108],
      [-118, -158],
    ],
    boostPads: [0.04, 0.32, 0.6, 0.88],
    apexZones: [0.17, 0.43, 0.72, 0.91],
    nitroCells: [
      { t: 0.11, offset: 4.5 },
      { t: 0.27, offset: -4.5 },
      { t: 0.52, offset: 4.5 },
      { t: 0.78, offset: -4.5 },
    ],
  },
];

export function getDriftTrackById(id: DriftTrackId): DriftTrackDef {
  return DRIFT_TRACKS.find((t) => t.id === id) ?? DRIFT_TRACKS[0];
}

export interface SampledTrackData {
  points: DriftTrackPoint[];
  totalLength: number;
}

function evalTrackElevation(track: DriftTrackDef, t: number): number {
  const waves = track.elevationWaves;
  if (!waves || waves.length === 0) return 0;
  // Smooth C^infinity envelope that anchors the start/finish straightaway cleanly at y = 0
  const envelope = 0.5 * (1 - Math.cos(2 * Math.PI * t));
  let h = 0;
  for (const [freq, amp, phase] of waves) {
    h += Math.sin(t * Math.PI * 2 * freq + phase) * amp;
  }
  return Math.max(-2.4, envelope * (h + 3.2));
}

export function sampleClosedTrackSpline(
  track: DriftTrackDef,
  samplesCount = 300
): SampledTrackData {
  const vectors = track.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(vectors, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const points: DriftTrackPoint[] = [];
  const eps = 1 / (samplesCount * 4);

  for (let i = 0; i < samplesCount; i++) {
    const t = i / samplesCount;
    const pt = curve.getPointAt(t);
    const y = evalTrackElevation(track, t);

    const tPrev = (t - eps + 1) % 1;
    const tNext = (t + eps) % 1;
    const pPrev = curve.getPointAt(tPrev);
    const pNext = curve.getPointAt(tNext);
    const yPrev = evalTrackElevation(track, tPrev);
    const yNext = evalTrackElevation(track, tNext);

    const dx = pNext.x - pPrev.x;
    const dy = yNext - yPrev;
    const dz = pNext.z - pPrev.z;
    const len3 = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len3;
    const ty = dy / len3;
    const tz = dz / len3;

    const horizLen = Math.hypot(tx, tz) || 1;
    const nx = -tz / horizLen;
    const nz = tx / horizLen;

    points.push({
      x: pt.x,
      y,
      z: pt.z,
      tx,
      ty,
      tz,
      nx,
      nz,
      t,
    });
  }

  return { points, totalLength };
}

export function projectOntoTrack(
  points: DriftTrackPoint[],
  x: number,
  z: number
): {
  closestIndex: number;
  point: DriftTrackPoint;
  distSq: number;
  dist: number;
} {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  return {
    closestIndex: bestIdx,
    point: points[bestIdx],
    distSq: bestDistSq,
    dist: Math.sqrt(bestDistSq),
  };
}
