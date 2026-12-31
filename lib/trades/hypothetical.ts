import type { HypotheticalOutcome, TradeStatus } from "@/db/schema";

export function parseHypotheticalOutcome(
  value: string | null | undefined
): HypotheticalOutcome | null {
  if (value === "successful" || value === "unsuccessful") return value;
  return null;
}

export function inferHypotheticalOutcomeFromPnl(
  pnlGbp: number | null | undefined,
  pnlPct: number | null | undefined
): HypotheticalOutcome | null {
  const pnl = pnlGbp ?? pnlPct;
  if (pnl == null || !Number.isFinite(pnl) || pnl === 0) return null;
  return pnl > 0 ? "successful" : "unsuccessful";
}

export function resolveHypotheticalOutcome(input: {
  isHypothetical: boolean;
  status: TradeStatus | string;
  hypotheticalOutcome?: HypotheticalOutcome | string | null;
  pnlGbp?: number | null;
  pnlPct?: number | null;
}): HypotheticalOutcome | null {
  if (!input.isHypothetical) return null;
  const explicit = parseHypotheticalOutcome(input.hypotheticalOutcome ?? null);
  if (explicit) return explicit;
  if (input.status !== "closed") return null;
  return inferHypotheticalOutcomeFromPnl(input.pnlGbp, input.pnlPct);
}

export function formatHypotheticalRecord(successful: number, unsuccessful: number): string {
  return `${successful} successful · ${unsuccessful} unsuccessful`;
}

export function formatHypotheticalRecordShort(successful: number, unsuccessful: number): string {
  return `${successful}W – ${unsuccessful}L`;
}
