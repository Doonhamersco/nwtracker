import type { HypotheticalOutcome, TradeStatus } from "@/db/schema";
import { resolveHypotheticalOutcome } from "@/lib/trades/hypothetical";

export interface TradeStatsInput {
  status: TradeStatus | string;
  isHypothetical: boolean;
  pnlGbp: number | null;
  pnlPct: number | null;
  hypotheticalOutcome: HypotheticalOutcome | string | null;
}

export interface TradeStats {
  openCount: number;
  closedCount: number;
  watchingCount: number;
  realisedPnlGbp: number;
  winRate: number | null;
  hypotheticalOpenCount: number;
  hypotheticalClosedCount: number;
  hypotheticalWatchingCount: number;
  hypotheticalSuccessful: number;
  hypotheticalUnsuccessful: number;
}

export function computeTradeStats(trades: TradeStatsInput[]): TradeStats {
  const real = trades.filter((trade) => !trade.isHypothetical);
  const paper = trades.filter((trade) => trade.isHypothetical);
  const realClosed = real.filter((trade) => trade.status === "closed");
  const withPnl = realClosed.filter((trade) => trade.pnlGbp != null);
  const wins = withPnl.filter((trade) => (trade.pnlGbp ?? 0) > 0);
  const realisedPnlGbp = realClosed.reduce((sum, trade) => sum + (trade.pnlGbp ?? 0), 0);

  let hypotheticalSuccessful = 0;
  let hypotheticalUnsuccessful = 0;
  for (const trade of paper) {
    if (trade.status !== "closed") continue;
    const outcome = resolveHypotheticalOutcome(trade);
    if (outcome === "successful") hypotheticalSuccessful += 1;
    if (outcome === "unsuccessful") hypotheticalUnsuccessful += 1;
  }

  return {
    openCount: real.filter((trade) => trade.status === "open").length,
    closedCount: realClosed.length,
    watchingCount: real.filter((trade) => trade.status === "watching").length,
    realisedPnlGbp: Math.round(realisedPnlGbp * 100) / 100,
    winRate: withPnl.length === 0 ? null : Math.round((wins.length / withPnl.length) * 1000) / 10,
    hypotheticalOpenCount: paper.filter((trade) => trade.status === "open").length,
    hypotheticalClosedCount: paper.filter((trade) => trade.status === "closed").length,
    hypotheticalWatchingCount: paper.filter((trade) => trade.status === "watching").length,
    hypotheticalSuccessful,
    hypotheticalUnsuccessful,
  };
}
