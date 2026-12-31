import { roundPence } from "@/lib/spending/money";
import type { TradeDirection } from "@/db/schema";

export interface TradePnlInput {
  direction: TradeDirection;
  entryPrice?: number | null;
  exitPrice?: number | null;
  positionSizeGbp?: number | null;
}

export interface TradePnl {
  pnlGbp: number;
  pnlPct: number;
}

export function calculateTradePnl(input: TradePnlInput): TradePnl | null {
  const entry = input.entryPrice;
  const exit = input.exitPrice;
  const size = input.positionSizeGbp;
  if (entry == null || exit == null || size == null) return null;
  if (!Number.isFinite(entry) || !Number.isFinite(exit) || !Number.isFinite(size)) return null;
  if (entry === 0) return null;

  const rawPct = ((exit - entry) / entry) * 100;
  const pnlPct = roundHundredths(input.direction === "short" ? -rawPct : rawPct);
  const pnlGbp = roundPence(size * (pnlPct / 100));
  return { pnlGbp, pnlPct };
}

export function resolveTradePnl(input: TradePnlInput & {
  pnlGbp?: number | null;
  pnlPct?: number | null;
  pnlOverridden?: boolean;
}): { pnlGbp: number | null; pnlPct: number | null; pnlOverridden: boolean } {
  if (input.pnlOverridden) {
    return {
      pnlGbp: input.pnlGbp ?? null,
      pnlPct: input.pnlPct ?? null,
      pnlOverridden: true,
    };
  }

  const calculated = calculateTradePnl(input);
  if (calculated) {
    return { ...calculated, pnlOverridden: false };
  }

  return {
    pnlGbp: input.pnlGbp ?? null,
    pnlPct: input.pnlPct ?? null,
    pnlOverridden: false,
  };
}

function roundHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}
