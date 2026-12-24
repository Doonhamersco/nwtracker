import { isoDateFrom, parseTakenAt } from "@/lib/dashboard-kpis";
import { londonToday } from "@/lib/training/dates";

export const RETURN_TIMEFRAMES = ["1W", "MTD", "1M", "3M", "YTD", "1Y", "ALL"] as const;
export type ReturnTimeframe = (typeof RETURN_TIMEFRAMES)[number];

export interface ReturnWorthPoint {
  snapshotId: string;
  takenAt: string;
  netWorthGbp: number | null;
  isPartial: boolean;
}

export interface ReturnSample {
  snapshotId: string | null;
  takenAt: string;
  isoDate: string;
  ts: number;
  worthGbp: number | null;
  returnPct: number;
  interpolated: boolean;
}

export type ReturnSeriesStatus = "ok" | "empty" | "insufficient" | "zero-baseline";

export interface ReturnSeries {
  status: ReturnSeriesStatus;
  timeframe: ReturnTimeframe;
  year: number | null;
  baselineWorthGbp: number | null;
  latestWorthGbp: number | null;
  totalReturnPct: number | null;
  samples: ReturnSample[];
  years: number[];
}

export interface PercentAxis {
  min: number;
  max: number;
  ticks: number[];
}

interface DatedWorth {
  snapshotId: string;
  takenAt: string;
  isoDate: string;
  ts: number;
  worthGbp: number;
}

const TIMEFRAME_SET = new Set<string>(RETURN_TIMEFRAMES);

export function isReturnTimeframe(value: string): value is ReturnTimeframe {
  return TIMEFRAME_SET.has(value);
}

/** Cumulative percent change from the period baseline. Null when the baseline is 0. */
export function percentReturn(current: number, baseline: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline === 0) {
    return null;
  }
  return ((current - baseline) / Math.abs(baseline)) * 100;
}

export function formatReturnPercent(percent: number, digits = 2): string {
  const sign = percent > 0 ? "+" : percent < 0 ? "-" : "";
  return `${sign}${Math.abs(percent).toFixed(digits)}%`;
}

export function returnSubtitle(
  timeframe: ReturnTimeframe,
  year: number | null,
  now = new Date()
): string {
  const currentYear = Number(londonToday(now).slice(0, 4));
  switch (timeframe) {
    case "1W":
      return "Total return this week";
    case "MTD":
      return "Total return this month";
    case "1M":
      return "Total return over 1 month";
    case "3M":
      return "Total return over 3 months";
    case "YTD":
      if (year !== null && year !== currentYear) return `Total return in ${year}`;
      return "Total return this year";
    case "1Y":
      return "Total return over 1 year";
    case "ALL":
      return "Total return since first snapshot";
  }
}

export function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day));
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

/** Shift a calendar day by whole months, clamping to the last day of the target month. */
export function addCalendarMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clamped = Math.min(day, lastDay);
  const yyyy = cursor.getUTCFullYear();
  const mm = String(cursor.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(clamped).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function returnWindow(
  timeframe: ReturnTimeframe,
  now = new Date(),
  year: number | null = null
): { startIso: string | null; endIso: string } {
  const today = londonToday(now);
  const currentYear = Number(today.slice(0, 4));
  const selectedYear = year ?? currentYear;

  switch (timeframe) {
    case "1W":
      return { startIso: shiftIsoDate(today, -7), endIso: today };
    case "MTD":
      return { startIso: `${today.slice(0, 7)}-01`, endIso: today };
    case "1M":
      return { startIso: addCalendarMonths(today, -1), endIso: today };
    case "3M":
      return { startIso: addCalendarMonths(today, -3), endIso: today };
    case "YTD":
      return {
        startIso: `${selectedYear}-01-01`,
        endIso: selectedYear === currentYear ? today : `${selectedYear}-12-31`,
      };
    case "1Y":
      return { startIso: addCalendarMonths(today, -12), endIso: today };
    case "ALL":
      return { startIso: null, endIso: today };
  }
}

function datedWorth(points: ReturnWorthPoint[]): DatedWorth[] {
  const byDay = new Map<string, DatedWorth>();
  const committed = points
    .filter((point) => !point.isPartial && point.netWorthGbp !== null)
    .slice()
    .sort((a, b) => parseTakenAt(a.takenAt) - parseTakenAt(b.takenAt));

  for (const point of committed) {
    const isoDate = isoDateFrom(point.takenAt);
    byDay.set(isoDate, {
      snapshotId: point.snapshotId,
      takenAt: point.takenAt,
      isoDate,
      ts: parseTakenAt(point.takenAt),
      worthGbp: point.netWorthGbp as number,
    });
  }

  return [...byDay.values()].sort((a, b) => a.ts - b.ts);
}

function yearsOf(rows: DatedWorth[]): number[] {
  const years = new Set<number>();
  for (const row of rows) years.add(Number(row.isoDate.slice(0, 4)));
  return [...years].sort((a, b) => a - b);
}

function windowRows(
  rows: DatedWorth[],
  startIso: string | null,
  endIso: string
): DatedWorth[] {
  const upToEnd = rows.filter((row) => row.isoDate <= endIso);
  if (startIso === null) return upToEnd;

  const beforeOrOnStart = upToEnd.filter((row) => row.isoDate <= startIso);
  const afterStart = upToEnd.filter((row) => row.isoDate > startIso);
  const baseline = beforeOrOnStart[beforeOrOnStart.length - 1] ?? afterStart[0];
  if (!baseline) return [];

  return [
    baseline,
    ...afterStart.filter((row) => row.snapshotId !== baseline.snapshotId),
  ];
}

function toSample(row: DatedWorth, returnPct: number): ReturnSample {
  return {
    snapshotId: row.snapshotId,
    takenAt: row.takenAt,
    isoDate: row.isoDate,
    ts: row.ts,
    worthGbp: row.worthGbp,
    returnPct,
    interpolated: false,
  };
}

/** Insert 0% points where the series crosses the baseline so split fills meet cleanly. */
export function insertZeroCrossings(samples: ReturnSample[]): ReturnSample[] {
  if (samples.length < 2) return samples;
  const next: ReturnSample[] = [samples[0]];

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    const crossed =
      (previous.returnPct > 0 && current.returnPct < 0) ||
      (previous.returnPct < 0 && current.returnPct > 0);

    if (crossed) {
      const span = previous.returnPct - current.returnPct;
      const t = span === 0 ? 0 : previous.returnPct / span;
      const ts = previous.ts + (current.ts - previous.ts) * t;
      const isoDate = new Date(ts).toISOString().slice(0, 10);
      next.push({
        snapshotId: null,
        takenAt: new Date(ts).toISOString(),
        isoDate,
        ts,
        worthGbp: null,
        returnPct: 0,
        interpolated: true,
      });
    }

    next.push(current);
  }

  return next;
}

export function buildReturnSeries(
  points: ReturnWorthPoint[],
  timeframe: ReturnTimeframe,
  now = new Date(),
  year: number | null = null
): ReturnSeries {
  const rows = datedWorth(points);
  const years = yearsOf(rows);
  const empty: ReturnSeries = {
    status: "empty",
    timeframe,
    year,
    baselineWorthGbp: null,
    latestWorthGbp: null,
    totalReturnPct: null,
    samples: [],
    years,
  };

  if (rows.length === 0) return empty;

  const { startIso, endIso } = returnWindow(timeframe, now, year);
  const selected = windowRows(rows, startIso, endIso);
  if (selected.length === 0) return empty;

  const baseline = selected[0];
  const latest = selected[selected.length - 1];
  const base = {
    timeframe,
    year,
    baselineWorthGbp: baseline.worthGbp,
    latestWorthGbp: latest.worthGbp,
    years,
  };

  if (selected.length < 2) {
    return {
      ...base,
      status: "insufficient",
      totalReturnPct: null,
      samples: [],
    };
  }

  if (baseline.worthGbp === 0) {
    return {
      ...base,
      status: "zero-baseline",
      totalReturnPct: null,
      samples: [],
    };
  }

  const samples = selected.map((row) => {
    const pct = percentReturn(row.worthGbp, baseline.worthGbp) ?? 0;
    return toSample(row, pct);
  });

  return {
    ...base,
    status: "ok",
    totalReturnPct: samples[samples.length - 1]?.returnPct ?? null,
    samples: insertZeroCrossings(samples),
  };
}

function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalised = raw / magnitude;
  const nice =
    normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 2.5 ? 2.5 : normalised <= 5 ? 5 : 10;
  return nice * magnitude;
}

/** Symmetric percentage axis around 0, with clean ticks that always include 0. */
export function percentAxis(values: number[]): PercentAxis {
  const peak = Math.max(1, ...values.map((value) => Math.abs(value)).filter(Number.isFinite));
  const padded = peak * 1.15;
  const step = niceStep(padded / 2);
  const max = Math.max(step, Math.ceil(padded / step) * step);
  const ticks: number[] = [];
  for (let tick = max; tick >= -max - step / 1000; tick -= step) {
    ticks.push(Number(tick.toFixed(6)));
  }
  return { min: -max, max, ticks };
}

export function realReturnSamples(samples: ReturnSample[]): ReturnSample[] {
  return samples.filter((sample) => !sample.interpolated);
}
