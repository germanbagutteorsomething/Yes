export type DinoRunnerSkinId = 'dino' | 'plane' | 'rocket';

export interface DinoRunnerProgressStats {
  bestScore: number;
  runsPlayed: number;
  selectedSkin: DinoRunnerSkinId;
  bestPlaneScore: number;
  bestRocketScore: number;
  totalDistance: number;
}
