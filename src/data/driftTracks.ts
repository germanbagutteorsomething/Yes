import * as THREE from 'three';
import type { DriftTrackDef, DriftTrackId, DriftTrackPoint } from '../types/drift';

export const DRIFT_TRACKS: DriftTrackDef[] = [
  {
    id: 'coastal-twilight',
    name: 'Coastal Twilight',
    tagline: 'Wide sunset sweepers and high-speed seaside straightaways.',
    difficulty: 'Flow',
    laps: 3,
    roadHalfWidth: 11.5,
    skyTop: '#0F172A',
    skyHorizon: '#EA580C',
    fogColor: '#3B2335',
    groundColor: '#1E293B',
    accentHex: '#38BDF8',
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
    name: 'Neon Canyon',
    tagline: 'Midnight desert hairpins lit by cyan apex pylons.',
    difficulty: 'Technical',
    laps: 3,
    roadHalfWidth: 10.5,
    skyTop: '#020617',
    skyHorizon: '#312E81',
    fogColor: '#1E1B4B',
    groundColor: '#18181B',
    accentHex: '#22D3EE',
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
    name: 'Alpine Switchbacks',
    tagline: 'Tight high-altitude S-curves demanding long handbrake chains.',
    difficulty: 'Pro',
    laps: 3,
    roadHalfWidth: 9.8,
    skyTop: '#0B132B',
    skyHorizon: '#0F766E',
    fogColor: '#134E4A',
    groundColor: '#1C252C',
    accentHex: '#34D399',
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
  samplesCount = 260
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
