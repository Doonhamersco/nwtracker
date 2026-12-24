"use client";

import { useCallback, useId, useMemo, useState, type PointerEvent } from "react";
import { Card } from "@/components/ui/Card";
import { formatFullGbp } from "@/components/dashboard/chart/format";
import {
  RETURN_TIMEFRAMES,
  buildReturnSeries,
  formatReturnPercent,
  percentAxis,
  realReturnSamples,
  returnSubtitle,
  type ReturnSample,
  type ReturnTimeframe,
  type ReturnWorthPoint,
} from "@/lib/return-chart";

interface ReturnChartProps {
  snapshots: ReturnWorthPoint[];
}

const TIMEFRAME_LABEL: Record<ReturnTimeframe, string> = {
  "1W": "1W",
  MTD: "MTD",
  "1M": "1M",
  "3M": "3M",
  YTD: "YTD",
  "1Y": "1Y",
  ALL: "All",
};

const PLOT_HEIGHT = 220;
const AXIS_WIDTH = 72;
const PAD_TOP = 12;
const PAD_BOTTOM = 28;
const PAD_LEFT = 4;
const COMPACT_WIDTH = 420;

function formatSampleDate(isoDate: string, withYear: boolean, compactMultiYear = false): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    day: compactMultiYear ? undefined : "numeric",
    month: "short",
    year: withYear || compactMultiYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

function nearestRealSample(samples: ReturnSample[], ts: number): ReturnSample | null {
  if (samples.length === 0) return null;
  let best = samples[0];
  let bestDistance = Math.abs(samples[0].ts - ts);
  for (const sample of samples) {
    const distance = Math.abs(sample.ts - ts);
    if (distance < bestDistance) {
      best = sample;
      bestDistance = distance;
    }
  }
  return best;
}

function xTicks(
  samples: ReturnSample[],
  withYear: boolean,
  compact: boolean
): Array<{ ts: number; label: string }> {
  const real = realReturnSamples(samples);
  if (real.length === 0) return [];
  const spanYears = real[0].isoDate.slice(0, 4) !== real[real.length - 1].isoDate.slice(0, 4);
  const labelFor = (isoDate: string) =>
    formatSampleDate(isoDate, withYear && !compact, compact && spanYears);

  if (real.length === 1) {
    return [{ ts: real[0].ts, label: labelFor(real[0].isoDate) }];
  }

  const count = Math.min(compact ? 2 : 4, real.length);
  const minTs = real[0].ts;
  const maxTs = real[real.length - 1].ts;
  const ticks: Array<{ ts: number; label: string }> = [];
  for (let index = 0; index < count; index += 1) {
    const target = minTs + ((maxTs - minTs) * index) / (count - 1);
    const point = nearestRealSample(real, target);
    if (!point) continue;
    if (ticks.some((tick) => tick.ts === point.ts)) continue;
    ticks.push({ ts: point.ts, label: labelFor(point.isoDate) });
  }
  return ticks;
}

function linePath(
  samples: ReturnSample[],
  xOf: (ts: number) => number,
  yOf: (pct: number) => number
): string {
  return samples
    .map((sample, index) => `${index === 0 ? "M" : "L"} ${xOf(sample.ts).toFixed(2)} ${yOf(sample.returnPct).toFixed(2)}`)
    .join(" ");
}

function areaPath(
  samples: ReturnSample[],
  xOf: (ts: number) => number,
  yOf: (pct: number) => number,
  zeroY: number
): string {
  if (samples.length === 0) return "";
  const line = linePath(samples, xOf, yOf);
  const last = samples[samples.length - 1];
  const first = samples[0];
  return `${line} L ${xOf(last.ts).toFixed(2)} ${zeroY.toFixed(2)} L ${xOf(first.ts).toFixed(2)} ${zeroY.toFixed(2)} Z`;
}

function nearestSample(samples: ReturnSample[], ts: number): ReturnSample | null {
  const real = realReturnSamples(samples);
  if (real.length === 0) return null;
  return nearestRealSample(real, ts);
}

export function ReturnChart({ snapshots }: ReturnChartProps) {
  const gradientId = useId().replace(/:/g, "");
  const [timeframe, setTimeframe] = useState<ReturnTimeframe>("YTD");
  const [year, setYear] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<ReturnSample | null>(null);

  const series = useMemo(
    () => buildReturnSeries(snapshots, timeframe, new Date(), timeframe === "YTD" ? year : null),
    [snapshots, timeframe, year]
  );

  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    setWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const years = series.years;
  const showYears = years.length > 1;
  const selectedYear = year ?? years[years.length - 1] ?? null;
  const compact = width > 0 && width < COMPACT_WIDTH;
  const withYearLabels =
    timeframe === "ALL" ||
    timeframe === "1Y" ||
    (years.length > 1 && (timeframe === "YTD" || timeframe === "3M"));

  const axis = percentAxis(series.samples.map((sample) => sample.returnPct));
  const plotWidth = Math.max(0, width - PAD_LEFT - AXIS_WIDTH);
  const plotHeight = PLOT_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const samples = series.samples;
  const dateTicks = xTicks(samples, withYearLabels, compact);
  const minTs = samples[0]?.ts ?? 0;
  const maxTs = samples[samples.length - 1]?.ts ?? 1;
  const tsSpan = Math.max(1, maxTs - minTs);

  const xOf = (ts: number) => PAD_LEFT + ((ts - minTs) / tsSpan) * plotWidth;
  const yOf = (pct: number) =>
    PAD_TOP + ((axis.max - pct) / (axis.max - axis.min || 1)) * plotHeight;
  const zeroY = yOf(0);

  const subtitle = returnSubtitle(timeframe, timeframe === "YTD" ? selectedYear : null);
  const total = series.totalReturnPct;
  const tone =
    total === null ? "text-muted" : total > 0 ? "text-positive" : total < 0 ? "text-negative" : "text-text";

  function selectTimeframe(next: ReturnTimeframe) {
    setTimeframe(next);
    setActive(null);
    setYear(null);
  }

  function pointerTs(event: PointerEvent<SVGSVGElement>): number | null {
    const rect = event.currentTarget.getBoundingClientRect();
    if (plotWidth <= 0) return null;
    const x = event.clientX - rect.left - PAD_LEFT;
    const ratio = Math.min(1, Math.max(0, x / plotWidth));
    return minTs + ratio * tsSpan;
  }

  const emptyCopy =
    series.status === "empty"
      ? "No snapshot data yet"
      : series.status === "insufficient"
        ? "Need at least two snapshots in this period"
        : series.status === "zero-baseline"
          ? "Return cannot be calculated from a £0 starting value"
          : null;

  return (
    <Card padding="hero">
      <div className="flex flex-col gap-1">
        <p
          className={`font-sans text-4xl font-bold tracking-tight tabular-nums sm:text-5xl ${tone}`}
          aria-live="polite"
        >
          {total === null ? "—" : formatReturnPercent(total)}
        </p>
        <p className="text-base text-muted sm:text-lg">{subtitle}</p>
      </div>

      {showYears && timeframe === "YTD" && (
        <div className="mt-4 flex max-w-full items-center gap-1 overflow-x-auto" role="group" aria-label="Year">
          {years.map((option) => {
            const on = option === selectedYear;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setYear(option);
                  setActive(null);
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  on ? "bg-bg-hover text-accent" : "text-muted hover:bg-bg-hover hover:text-text"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      )}

      <div ref={measure} className="relative mt-6 w-full min-w-0">
        {emptyCopy ? (
          <div className="flex h-[220px] items-center justify-center">
            <p className="text-sm text-muted">{emptyCopy}</p>
          </div>
        ) : (
          <svg
            width="100%"
            height={PLOT_HEIGHT}
            viewBox={`0 0 ${Math.max(width, 1)} ${PLOT_HEIGHT}`}
            role="img"
            aria-label={`${subtitle}: ${total === null ? "unavailable" : formatReturnPercent(total)}`}
            className="touch-none overflow-visible"
            onPointerMove={(event) => {
              const ts = pointerTs(event);
              if (ts === null) return;
              setActive(nearestSample(samples, ts));
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "touch") return;
              setActive(null);
            }}
            onPointerDown={(event) => {
              const ts = pointerTs(event);
              if (ts === null) return;
              setActive(nearestSample(samples, ts));
            }}
          >
            <defs>
              <linearGradient id={`${gradientId}-gain`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--nw-positive)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--nw-positive)" stopOpacity={0.04} />
              </linearGradient>
              <linearGradient id={`${gradientId}-loss`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="var(--nw-negative)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--nw-negative)" stopOpacity={0.04} />
              </linearGradient>
              <clipPath id={`${gradientId}-above`}>
                <rect x={0} y={0} width={Math.max(width, 1)} height={Math.max(0, zeroY + 1.25)} />
              </clipPath>
              <clipPath id={`${gradientId}-below`}>
                <rect
                  x={0}
                  y={zeroY + 1.25}
                  width={Math.max(width, 1)}
                  height={Math.max(0, PLOT_HEIGHT - zeroY - 1.25)}
                />
              </clipPath>
            </defs>

            {axis.ticks.map((tick) => {
              const y = yOf(tick);
              return (
                <text
                  key={tick}
                  x={Math.max(width, 1) - 4}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted"
                  fontSize={11}
                >
                  {formatReturnPercent(tick)}
                </text>
              );
            })}

            <line
              x1={PAD_LEFT}
              x2={PAD_LEFT + plotWidth}
              y1={zeroY}
              y2={zeroY}
              stroke="var(--nw-muted)"
              strokeDasharray="3 4"
              strokeOpacity={0.7}
            />

            <g clipPath={`url(#${gradientId}-above)`}>
              <path d={areaPath(samples, xOf, yOf, zeroY)} fill={`url(#${gradientId}-gain)`} />
              <path
                d={linePath(samples, xOf, yOf)}
                fill="none"
                stroke="var(--nw-positive)"
                strokeWidth={2.25}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
            <g clipPath={`url(#${gradientId}-below)`}>
              <path d={areaPath(samples, xOf, yOf, zeroY)} fill={`url(#${gradientId}-loss)`} />
              <path
                d={linePath(samples, xOf, yOf)}
                fill="none"
                stroke="var(--nw-negative)"
                strokeWidth={2.25}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>

            {dateTicks.map((tick, index) => {
              const first = index === 0;
              const last = index === dateTicks.length - 1;
              return (
                <text
                  key={tick.ts}
                  x={first ? PAD_LEFT : last ? PAD_LEFT + plotWidth : xOf(tick.ts)}
                  y={PLOT_HEIGHT - 6}
                  textAnchor={first ? "start" : last ? "end" : "middle"}
                  className="fill-placeholder"
                  fontSize={11}
                >
                  {tick.label}
                </text>
              );
            })}

            {active && (
              <>
                <line
                  x1={xOf(active.ts)}
                  x2={xOf(active.ts)}
                  y1={PAD_TOP}
                  y2={PAD_TOP + plotHeight}
                  stroke="var(--nw-border-strong)"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={xOf(active.ts)}
                  cy={yOf(active.returnPct)}
                  r={5}
                  fill={active.returnPct >= 0 ? "var(--nw-positive)" : "var(--nw-negative)"}
                  stroke="var(--nw-bg-card)"
                  strokeWidth={2}
                />
              </>
            )}
          </svg>
        )}

        {active && active.worthGbp !== null && (
          <div
            className="pointer-events-none absolute z-10 min-w-[160px] rounded-xl border border-border bg-bg-card px-3.5 py-2.5 shadow-lg"
            style={{
              left: Math.min(
                Math.max(8, xOf(active.ts) - 80),
                Math.max(8, width - 176)
              ),
              top: 8,
            }}
            role="status"
          >
            <p className="mb-1 text-xs text-muted">{formatSampleDate(active.isoDate, true)}</p>
            <p
              className={`font-mono text-base font-medium tabular-nums ${
                active.returnPct >= 0 ? "text-positive" : "text-negative"
              }`}
            >
              {formatReturnPercent(active.returnPct)}
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-text">
              {formatFullGbp(active.worthGbp)}
            </p>
          </div>
        )}
      </div>

      <div
        className="mt-4 flex max-w-full items-center justify-between gap-0.5 overflow-x-auto"
        role="tablist"
        aria-label="Return timeframe"
      >
        {RETURN_TIMEFRAMES.map((option) => {
          const on = timeframe === option;
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => selectTimeframe(option)}
              className={`shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:px-3.5 ${
                on ? "bg-bg-hover text-accent" : "text-muted hover:bg-bg-hover hover:text-text"
              }`}
            >
              {TIMEFRAME_LABEL[option]}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
