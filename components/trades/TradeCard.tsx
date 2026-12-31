"use client"

import Link from "next/link"
import { Image as ImageIcon, NotebookPen } from "lucide-react"
import { formatHoldDuration } from "@/lib/trades/duration"
import {
  directionLabel,
  formatLevel,
  formatTradePnlGbp,
  formatTradePnlPct,
  hypotheticalOutcomeLabel,
  pnlTone,
  statusLabel,
} from "@/lib/trades/format"
import type { TradeListItem } from "./types"

export function TradeCard({
  trade,
  href,
}: {
  trade: TradeListItem
  href: string
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-3 rounded-2xl border border-border bg-bg-card p-4 transition-colors hover:bg-bg-hover"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-lg font-medium tracking-tight text-text">{trade.ticker}</p>
            <Badge tone={trade.direction === "short" ? "short" : "long"}>
              {directionLabel(trade.direction)}
            </Badge>
            <Badge tone={trade.status}>{statusLabel(trade.status)}</Badge>
            {trade.isHypothetical && <Badge tone="hypothetical">Hypothetical</Badge>}
            {trade.isHypothetical && hypotheticalOutcomeLabel(trade.resolvedHypotheticalOutcome) && (
              <Badge
                tone={trade.resolvedHypotheticalOutcome === "successful" ? "successful" : "unsuccessful"}
              >
                {hypotheticalOutcomeLabel(trade.resolvedHypotheticalOutcome)}
              </Badge>
            )}
          </div>
          {trade.title && <p className="mt-0.5 truncate text-sm text-muted">{trade.title}</p>}
        </div>
        <div className={`text-right ${pnlTone(trade.pnlGbp ?? trade.pnlPct)}`}>
          {trade.isHypothetical && (
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Paper P&amp;L</p>
          )}
          <p className="text-sm font-semibold">{formatTradePnlGbp(trade.pnlGbp)}</p>
          <p className="text-xs">{formatTradePnlPct(trade.pnlPct)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {trade.timeframe && <span>{trade.timeframe}</span>}
        <span>{formatHoldDuration(trade.holdDays)}</span>
        {trade.tags.map((tag) => (
          <span key={tag} className="rounded-full bg-bg-hover px-2 py-0.5 text-[11px] text-text">
            {tag}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <Level label="Entry" value={formatLevel(trade.entryPrice, trade.currency)} />
        <Level label="Stop" value={formatLevel(trade.stopLoss, trade.currency)} />
        <Level label="Target" value={formatLevel(trade.targetPrice, trade.currency)} />
        <Level
          label={trade.status === "closed" ? "Exit" : "Size"}
          value={
            trade.status === "closed"
              ? formatLevel(trade.exitPrice, trade.currency)
              : trade.positionSizeGbp != null
                ? `£${trade.positionSizeGbp}`
                : "—"
          }
        />
      </div>

      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <NotebookPen size={12} />
          {trade.updateCount} {trade.updateCount === 1 ? "update" : "updates"}
        </span>
        <span className="inline-flex items-center gap-1">
          <ImageIcon size={12} />
          {trade.imageCount} {trade.imageCount === 1 ? "chart" : "charts"}
        </span>
      </div>
    </Link>
  )
}

function Level({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 font-medium text-text">{value}</p>
    </div>
  )
}

function Badge({
  children,
  tone,
}: {
  children: React.ReactNode
  tone: "long" | "short" | "open" | "closed" | "watching" | "hypothetical" | "successful" | "unsuccessful"
}) {
  const styles = {
    long: "bg-positive/10 text-positive",
    short: "bg-negative/10 text-negative",
    open: "bg-accent/10 text-accent",
    closed: "bg-bg-hover text-muted",
    watching: "bg-partial-bg text-partial",
    hypothetical: "bg-accent/10 text-accent",
    successful: "bg-completed-bg text-completed",
    unsuccessful: "bg-missed-bg text-missed",
  } as const
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[tone]}`}>
      {children}
    </span>
  )
}
