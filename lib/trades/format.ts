import { formatGbp } from "@/lib/spending/money";
import type { TradeDirection, TradeStatus, TradeUpdateType } from "@/db/schema";

export const TRADE_TIMEFRAMES = ["1D", "1W", "Multi-week", "Monthly"] as const;

export const TRADE_UPDATE_LABELS: Record<TradeUpdateType, string> = {
  thought: "Thought",
  thesis_update: "Thesis Update",
  scale: "Scale In / Out",
  exit: "Exit / Post-Mortem",
};

export function formatTradePnlGbp(value: number | null): string {
  if (value == null) return "—";
  const formatted = formatGbp(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `−${formatted}`;
  return formatted;
}

export function formatTradePnlPct(value: number | null): string {
  if (value == null) return "—";
  const abs = Math.abs(value).toFixed(2);
  if (value > 0) return `+${abs}%`;
  if (value < 0) return `−${abs}%`;
  return `${abs}%`;
}

export function pnlTone(value: number | null): string {
  if (value == null || value === 0) return "text-muted";
  return value > 0 ? "text-positive" : "text-negative";
}

export function directionLabel(direction: TradeDirection): string {
  return direction === "short" ? "Short" : "Long";
}

export function statusLabel(status: TradeStatus): string {
  if (status === "closed") return "Closed";
  if (status === "watching") return "Watching";
  return "Open";
}

export function hypotheticalOutcomeLabel(
  outcome: "successful" | "unsuccessful" | null | undefined
): string | null {
  if (outcome === "successful") return "Successful";
  if (outcome === "unsuccessful") return "Unsuccessful";
  return null;
}

export function formatLevel(value: number | null, currency: string): string {
  if (value == null) return "—";
  return `${trimNumber(value)} ${currency}`;
}

export function formatTradeDate(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatTradeDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function nowDateTimeLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}T${hours}:${minutes}`;
}

export function toDateTimeLocal(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return nowDateTimeLocal();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}T${hours}:${minutes}`;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10000) / 10000);
}
