import type { GoalMetricType } from "@/db/schema";

const DECIMAL_INPUT = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/;

export interface ParsedGoalNumber {
  value: number;
  text: string;
}

/** Parse a typed goal figure, keeping the original decimal spelling such as 11.10. */
export function parseGoalNumberInput(raw: string): ParsedGoalNumber | null {
  const trimmed = raw.trim().replace(/^£/, "").trim();
  if (!trimmed || !DECIMAL_INPUT.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  return { value, text: trimmed };
}

function fractionDigitsFromText(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.trim().match(/\.(\d+)$/);
  return match ? match[1].length : 0;
}

export function formatGoalValue(
  value: number,
  metricType: GoalMetricType,
  displayText?: string | null
): string {
  if (metricType === "LIFE_METRIC") {
    const preserved = displayText?.trim();
    if (preserved) return preserved.replace(/^£/, "");
    return value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  }

  if (value === 0) return "£0";
  if (value >= 1_000_000) {
    return "£" + (value / 1_000_000).toFixed(2) + "M";
  }
  if (value >= 1_000) {
    return "£" + value.toLocaleString("en-GB", { maximumFractionDigits: 0 });
  }

  const digits = fractionDigitsFromText(displayText);
  if (digits !== null && digits > 0) {
    return value.toLocaleString("en-GB", {
      minimumFractionDigits: Math.min(digits, 2),
      maximumFractionDigits: 2,
    });
  }

  return value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
}

export function formatGoalProgressPercent(percent: number): string {
  if (!Number.isFinite(percent)) return "—";
  const rounded = Math.round(percent * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function closedGoalProgressPercent(
  decrease: boolean,
  currentValue: number,
  targetValue: number,
  computed: number | null
): number | null {
  if (computed !== null) return computed;
  if (decrease) return null;
  if (targetValue === 0) return currentValue === 0 ? 100 : null;
  return (currentValue / targetValue) * 100;
}
