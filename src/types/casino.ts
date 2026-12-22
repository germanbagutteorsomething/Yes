export interface CasinoProgressStats {
  bestProfit?: number;
  bestWin: number;
  bestWinGame: string;
  bestDay: number;
  currentDay: number;
  currentBalance: number;
  totalRounds: number;
  lastSyncedRounds: number;
  lastSyncedDay: number;
}
