import { describe, expect, it } from "vitest";
import {
  addCalendarMonths,
  buildReturnSeries,
  formatReturnPercent,
  insertZeroCrossings,
  percentAxis,
  percentReturn,
  returnSubtitle,
  returnWindow,
  type ReturnSample,
  type ReturnWorthPoint,
} from "@/lib/return-chart";

function snap(
  id: string,
  takenAt: string,
  netWorthGbp: number | null,
  isPartial = false
): ReturnWorthPoint {
  return { snapshotId: id, takenAt, netWorthGbp, isPartial };
}

const NOW = new Date("2026-12-24T12:00:00Z");

describe("percentReturn", () => {
  it("measures gain and loss against the absolute baseline", () => {
    expect(percentReturn(11240, 10000)).toBeCloseTo(12.4, 5);
    expect(percentReturn(6320, 10000)).toBeCloseTo(-36.8, 5);
    expect(percentReturn(-5000, -10000)).toBeCloseTo(50, 5);
  });

  it("returns null when the starting value is zero", () => {
    expect(percentReturn(1200, 0)).toBeNull();
  });
});

describe("formatReturnPercent", () => {
  it("uses two decimal places and an explicit sign", () => {
    expect(formatReturnPercent(12.4)).toBe("+12.40%");
    expect(formatReturnPercent(-36.8)).toBe("-36.80%");
    expect(formatReturnPercent(0)).toBe("0.00%");
  });
});

describe("returnWindow", () => {
  it("anchors YTD, MTD, and rolling windows to the London calendar", () => {
    expect(returnWindow("YTD", NOW)).toEqual({ startIso: "2026-01-01", endIso: "2026-12-24" });
    expect(returnWindow("YTD", NOW, 2025)).toEqual({ startIso: "2025-01-01", endIso: "2025-12-31" });
    expect(returnWindow("MTD", NOW)).toEqual({ startIso: "2026-12-01", endIso: "2026-12-24" });
    expect(returnWindow("1W", NOW).startIso).toBe("2026-12-17");
    expect(returnWindow("1M", NOW).startIso).toBe("2026-11-24");
    expect(returnWindow("3M", NOW).startIso).toBe("2026-09-24");
    expect(returnWindow("1Y", NOW).startIso).toBe("2025-12-24");
    expect(returnWindow("ALL", NOW).startIso).toBeNull();
  });

  it("clamps month shifts onto shorter months", () => {
    expect(addCalendarMonths("2026-03-31", -1)).toBe("2026-02-28");
  });
});

describe("buildReturnSeries", () => {
  const history = [
    snap("y24", "2024-12-20 12:00:00", 100000),
    snap("jan", "2025-01-15 12:00:00", 104000),
    snap("jun", "2025-06-15 12:00:00", 98000),
    snap("dec25", "2025-12-20 12:00:00", 110000),
    snap("jan26", "2026-01-18 12:00:00", 112000),
    snap("jun26", "2026-06-18 12:00:00", 90000),
    snap("nov26", "2026-11-27 12:00:00", 86000),
    snap("dec26", "2026-12-20 12:00:00", 84200),
  ];

  it("uses the last snapshot on or before 1 January as the YTD baseline", () => {
    const series = buildReturnSeries(history, "YTD", NOW);
    expect(series.status).toBe("ok");
    expect(series.baselineWorthGbp).toBe(110000);
    expect(series.latestWorthGbp).toBe(84200);
    expect(series.totalReturnPct).toBeCloseTo(((84200 - 110000) / 110000) * 100, 5);
    expect(series.samples[0]?.returnPct).toBe(0);
    expect(series.years).toEqual([2024, 2025, 2026]);
  });

  it("filters a past YTD year through 31 December", () => {
    const series = buildReturnSeries(history, "YTD", NOW, 2025);
    expect(series.status).toBe("ok");
    expect(series.baselineWorthGbp).toBe(100000);
    expect(series.latestWorthGbp).toBe(110000);
    expect(series.totalReturnPct).toBeCloseTo(10, 5);
    expect(series.samples.at(-1)?.isoDate).toBe("2025-12-20");
  });

  it("measures All from the first snapshot", () => {
    const series = buildReturnSeries(history, "ALL", NOW);
    expect(series.baselineWorthGbp).toBe(100000);
    expect(series.totalReturnPct).toBeCloseTo(-15.8, 5);
  });

  it("includes the prior snapshot when a short window is sparse", () => {
    const series = buildReturnSeries(history, "1W", NOW);
    expect(series.status).toBe("ok");
    expect(series.baselineWorthGbp).toBe(86000);
    expect(series.latestWorthGbp).toBe(84200);
    expect(series.samples.filter((sample) => !sample.interpolated)).toHaveLength(2);
  });

  it("reports insufficient history when the window has fewer than two points", () => {
    const series = buildReturnSeries(
      [snap("only", "2026-12-20 12:00:00", 84200)],
      "YTD",
      NOW
    );
    expect(series.status).toBe("insufficient");
    expect(series.totalReturnPct).toBeNull();
  });

  it("handles an empty series and skips partial snapshots", () => {
    expect(buildReturnSeries([], "ALL", NOW).status).toBe("empty");
    const series = buildReturnSeries(
      [
        snap("partial", "2026-12-01 12:00:00", 1, true),
        snap("a", "2026-01-02 12:00:00", 100),
        snap("b", "2026-06-02 12:00:00", 110),
      ],
      "YTD",
      NOW
    );
    expect(series.status).toBe("ok");
    expect(series.baselineWorthGbp).toBe(100);
    expect(series.totalReturnPct).toBeCloseTo(10, 5);
  });

  it("refuses a zero starting value and still measures from a negative baseline", () => {
    const zero = buildReturnSeries(
      [snap("a", "2026-01-02 12:00:00", 0), snap("b", "2026-06-02 12:00:00", 500)],
      "YTD",
      NOW
    );
    expect(zero.status).toBe("zero-baseline");

    const negative = buildReturnSeries(
      [snap("a", "2026-01-02 12:00:00", -10000), snap("b", "2026-06-02 12:00:00", -5000)],
      "YTD",
      NOW
    );
    expect(negative.status).toBe("ok");
    expect(negative.totalReturnPct).toBeCloseTo(50, 5);
  });

  it("keeps one snapshot per calendar day", () => {
    const series = buildReturnSeries(
      [
        snap("morning", "2026-01-02 09:00:00", 100),
        snap("evening", "2026-01-02 18:00:00", 120),
        snap("later", "2026-06-02 12:00:00", 150),
      ],
      "YTD",
      NOW
    );
    expect(series.baselineWorthGbp).toBe(120);
    expect(series.totalReturnPct).toBeCloseTo(25, 5);
  });
});

describe("insertZeroCrossings", () => {
  it("adds a 0% sample where the return changes sign", () => {
    const samples: ReturnSample[] = [
      {
        snapshotId: "a",
        takenAt: "2026-01-01T12:00:00.000Z",
        isoDate: "2026-01-01",
        ts: Date.parse("2026-01-01T12:00:00.000Z"),
        worthGbp: 100,
        returnPct: 10,
        interpolated: false,
      },
      {
        snapshotId: "b",
        takenAt: "2026-02-01T12:00:00.000Z",
        isoDate: "2026-02-01",
        ts: Date.parse("2026-02-01T12:00:00.000Z"),
        worthGbp: 90,
        returnPct: -10,
        interpolated: false,
      },
    ];
    const crossed = insertZeroCrossings(samples);
    expect(crossed).toHaveLength(3);
    expect(crossed[1]?.returnPct).toBe(0);
    expect(crossed[1]?.interpolated).toBe(true);
  });
});

describe("percentAxis", () => {
  it("builds a symmetric scale with 0 and matching signed ticks", () => {
    const axis = percentAxis([22, -36.8, 4]);
    expect(axis.min).toBe(-axis.max);
    expect(axis.ticks).toContain(0);
    expect(axis.max).toBeGreaterThanOrEqual(36.8);
    expect(axis.ticks[0]).toBe(axis.max);
    expect(axis.ticks.at(-1)).toBe(axis.min);
  });
});

describe("returnSubtitle", () => {
  it("matches the selected timeframe copy", () => {
    expect(returnSubtitle("YTD", 2026, NOW)).toBe("Total return this year");
    expect(returnSubtitle("YTD", 2025, NOW)).toBe("Total return in 2025");
    expect(returnSubtitle("1Y", null, NOW)).toBe("Total return over 1 year");
    expect(returnSubtitle("ALL", null, NOW)).toBe("Total return since first snapshot");
  });
});
