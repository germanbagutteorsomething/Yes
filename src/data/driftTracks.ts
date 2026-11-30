import * as THREE from 'three';
import type { DriftTrackDef, DriftTrackId, DriftTrackPoint } from '../types/drift';

export const DRIFT_TRACKS: DriftTrackDef[] = [
  {
    id: 'coastal-twilight',
    name: 'Pacific Coast GP',
    location: 'Big Sur, California',
    tagline: 'Golden-hour ocean cliffs, palm-lined straights, and sweeping coastal bends.',
    difficulty: 'Flow',
    biome: 'coastal',
    curbStyle: 'red-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 11.5,
    skyTop: '#0F172A',
    skyHorizon: '#EA580C',
    fogColor: '#3B2335',
    groundColor: '#2B3A2C',
    accentHex: '#38BDF8',
    sunColor: '#FFCF8B',
    sunPos: [140, 95, -130],
    controlPoints: [
      [0, -110],
      [95, -105],
      [150, -35],
      [125, 55],
      [45, 95],
      [-55, 115],
      [-140, 65],
      [-145, -35],
      [-85, -98],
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
    tagline: 'Twilight sandstone mesas with high-speed canyon chutes and hairpins.',
    difficulty: 'Technical',
    biome: 'desert',
    curbStyle: 'yellow-black',
    laps: 3,
    roadHalfWidth: 10.6,
    skyTop: '#090D24',
    skyHorizon: '#9A3412',
    fogColor: '#311D2C',
    groundColor: '#5C3222',
    accentHex: '#22D3EE',
    sunColor: '#FDBA74',
    sunPos: [-150, 105, -90],
    controlPoints: [
      [0, -125],
      [110, -120],
      [165, -45],
      [85, 0],
      [155, 85],
      [60, 140],
      [-55, 95],
      [-145, 125],
      [-170, 20],
      [-105, -60],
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
    tagline: 'Crisp mountain air, evergreen forests, and demanding double switchbacks.',
    difficulty: 'Pro',
    biome: 'alpine',
    curbStyle: 'red-white',
    laps: 3,
    roadHalfWidth: 10.0,
    skyTop: '#0C4A6E',
    skyHorizon: '#BAE6FD',
    fogColor: '#64748B',
    groundColor: '#2B3F33',
    accentHex: '#34D399',
    sunColor: '#FFF7E0',
    sunPos: [130, 185, -80],
    controlPoints: [
      [0, -135],
      [120, -135],
      [160, -60],
      [55, -20],
      [155, 45],
      [115, 130],
      [0, 85],
      [-105, 135],
      [-165, 55],
      [-85, -15],
      [-145, -90],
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
    tagline: 'Tight urban bayfront walls, marina yachts, and chicane apexes.',
    difficulty: 'Pro',
    biome: 'harbor',
    curbStyle: 'red-white',
    hasWater: true,
    laps: 3,
    roadHalfWidth: 9.8,
    skyTop: '#0F172A',
    skyHorizon: '#F59E0B',
    fogColor: '#334155',
    groundColor: '#334155',
    accentHex: '#FBBF24',
    sunColor: '#FFE4B5',
    sunPos: [150, 120, 90],
    controlPoints: [
      [0, -140],
      [125, -140],
      [175, -75],
      [140, 10],
      [180, 95],
      [95, 145],
      [10, 100],
      [-95, 140],
      [-170, 75],
      [-130, -10],
      [-165, -90],
      [-90, -135],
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
    tagline: 'Flowing cherry-blossom mountain esses and high-speed Dunlop curves.',
    difficulty: 'Technical',
    biome: 'sakura',
    curbStyle: 'green-white',
    laps: 3,
    roadHalfWidth: 11.0,
    skyTop: '#1E3A8A',
    skyHorizon: '#FDBA74',
    fogColor: '#7C5E6F',
    groundColor: '#2E4032',
    accentHex: '#F472B6',
    sunColor: '#FFF1D6',
    sunPos: [120, 155, -100],
    controlPoints: [
      [0, -145],
      [115, -140],
      [175, -70],
      [120, -15],
      [170, 55],
      [115, 135],
      [25, 110],
      [-65, 150],
      [-165, 95],
      [-175, -5],
      [-100, -55],
      [-145, -120],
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
    tagline: 'Damp reflective GP tarmac built for flat-out linked S-sweepers.',
    difficulty: 'Flow',
    biome: 'circuit',
    curbStyle: 'green-white',
    wetRoad: true,
    laps: 3,
    roadHalfWidth: 12.2,
    skyTop: '#1E293B',
    skyHorizon: '#94A3B8',
    fogColor: '#475569',
    groundColor: '#243B2A',
    accentHex: '#10B981',
    sunColor: '#E2E8F0',
    sunPos: [-90, 180, -110],
    controlPoints: [
      [0, -150],
      [135, -150],
      [195, -80],
      [150, 15],
      [185, 110],
      [85, 155],
      [-10, 125],
      [-110, 155],
      [-185, 85],
      [-140, -10],
      [-180, -100],
      [-95, -145],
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
    tagline: 'Arctic fjord perimeter with snowbanks, basalt cliffs, and aurora skies.',
    difficulty: 'Pro',
    biome: 'arctic',
    curbStyle: 'blue-white',
    wetRoad: true,
    hasWater: true,
    laps: 3,
    roadHalfWidth: 10.8,
    skyTop: '#042F2E',
    skyHorizon: '#2DD4BF',
    fogColor: '#134E4A',
    groundColor: '#CBD5E1',
    accentHex: '#2DD4BF',
    sunColor: '#CCFBF1',
    sunPos: [100, 125, -150],
    controlPoints: [
      [0, -135],
      [115, -130],
      [185, -45],
      [155, 70],
      [55, 145],
      [-45, 95],
      [-135, 140],
      [-185, 45],
      [-130, -55],
      [-85, -125],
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
    tagline: 'Midnight skyline expressway with ultra-fast bends and technical ramps.',
    difficulty: 'Master',
    biome: 'city',
    curbStyle: 'yellow-black',
    wetRoad: true,
    hasWater: true,
    laps: 3,
    roadHalfWidth: 11.2,
    skyTop: '#020617',
    skyHorizon: '#1E1B4B',
    fogColor: '#0F172A',
    groundColor: '#111827',
    accentHex: '#38BDF8',
    sunColor: '#93C5FD',
    sunPos: [-120, 140, 120],
    controlPoints: [
      [0, -160],
      [155, -160],
      [210, -85],
      [170, 20],
      [200, 120],
      [95, 165],
      [-25, 140],
      [-145, 155],
      [-205, 65],
      [-160, -35],
      [-190, -120],
      [-105, -155],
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
];

export function getDriftTrackById(id: DriftTrackId): DriftTrackDef {
  return DRIFT_TRACKS.find((t) => t.id === id) ?? DRIFT_TRACKS[0];
}

export interface SampledTrackData {
  points: DriftTrackPoint[];
  totalLength: number;
}

export function sampleClosedTrackSpline(
  track: DriftTrackDef,
  samplesCount = 280
): SampledTrackData {
  const vectors = track.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(vectors, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const points: DriftTrackPoint[] = [];

  for (let i = 0; i < samplesCount; i++) {
    const t = i / samplesCount;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const nx = -tan.z;
    const nz = tan.x;
    points.push({
      x: pt.x,
      z: pt.z,
      tx: tan.x,
      tz: tan.z,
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
