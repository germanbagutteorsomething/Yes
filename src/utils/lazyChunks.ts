export type PrefetchableGameKey =
  | 'ski'
  | 'pool'
  | 'heist'
  | 'drift'
  | 'brawl'
  | 'striker'
  | 'referee'
  | 'sketch'
  | 'hookshot'
  | 'autobahn'
  | 'batcave'
  | 'blockblast'
  | 'brickblitz'
  | 'dinorunner'
  | 'pixelpfad'
  | 'metrodash'
  | 'crownclash'
  | 'casino'
  | 'puzzles'
  | 'learn'
  | 'endgames'
  | 'archive'
  | 'bug-fixes'
  | 'admin'
  | 'report'
  | 'pm'
  | 'leaderboards';

export const chunkLoaders = {
  ski: () => import('../components/SkiGameWorkspace'),
  pool: () => import('../components/PoolGameWorkspace'),
  heist: () => import('../components/HeistGameWorkspace'),
  drift: () => import('../components/DriftGameWorkspace'),
  brawl: () => import('../components/BrawlGameWorkspace'),
  striker: () => import('../components/StrikerGameWorkspace'),
  referee: () => import('../components/RefereeGameWorkspace'),
  sketch: () => import('../components/SketchGameWorkspace'),
  hookshot: () => import('../components/HookshotGameWorkspace'),
  autobahn: () => import('../components/AutobahnGameWorkspace'),
  batcave: () => import('../components/BatCaveGameWorkspace'),
  blockblast: () => import('../components/BlockBlastGameWorkspace'),
  brickblitz: () => import('../components/BrickBlitzGameWorkspace'),
  dinorunner: () => import('../components/DinoRunnerGameWorkspace'),
  pixelpfad: () => import('../components/PixelpfadGameWorkspace'),
  metrodash: () => import('../components/MetroDashGameWorkspace'),
  crownclash: () => import('../components/CrownClashGameWorkspace'),
  casino: () => import('../components/CasinoGameWorkspace'),
  puzzles: () => import('../components/PuzzlesWorkspace'),
  learn: () => import('../components/LearnWorkspace'),
  endgames: () => import('../components/EndgamesWorkspace'),
  archive: () => import('../components/ArchiveWorkspace'),
  'bug-fixes': () => import('../components/ChessBugFixesWorkspace'),
  admin: () => import('../components/AdminPanelModal'),
  report: () => import('../components/PlayerReportModal'),
  pm: () => import('../components/PlayerPmModal'),
  leaderboards: () => import('../components/LeaderboardWorkspace'),
} as const;

const prefetched = new Set<PrefetchableGameKey>();

export function prefetchGameChunk(key: PrefetchableGameKey): void {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  try {
    void chunkLoaders[key]().catch(() => {
      prefetched.delete(key);
    });
  } catch {
    prefetched.delete(key);
  }
}
