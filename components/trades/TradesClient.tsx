"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Search, TrendingUp } from "lucide-react"
import { formatGbp } from "@/lib/spending/money"
import { resolveHypotheticalOutcome } from "@/lib/trades/hypothetical"
import { computeTradeStats } from "@/lib/trades/stats"
import { TradeCard } from "./TradeCard"
import { TradeForm, draftToPayload, type TradeDraft } from "./TradeForm"
import type { TradeFilter, TradeKindFilter, TradeListItem, TradeStats } from "./types"

const FILTERS: Array<{ value: TradeFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "watching", label: "Watching" },
]

const KIND_FILTERS: Array<{ value: TradeKindFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "real", label: "Real" },
  { value: "hypothetical", label: "Hypothetical" },
]

export function TradesClient({
  initialTrades = [],
  initialStats,
  previewTrades,
  detailBasePath = "/trades",
}: {
  initialTrades?: TradeListItem[]
  initialStats?: TradeStats
  previewTrades?: TradeListItem[]
  detailBasePath?: string
}) {
  const preview = Boolean(previewTrades)
  const router = useRouter()
  const seed = previewTrades ?? initialTrades
  const [trades, setTrades] = useState<TradeListItem[]>(seed)
  const [stats, setStats] = useState<TradeStats>(
    previewTrades ? statsFrom(previewTrades) : (initialStats ?? statsFrom(initialTrades))
  )
  const [filter, setFilter] = useState<TradeFilter>("all")
  const [kindFilter, setKindFilter] = useState<TradeKindFilter>("all")
  const [query, setQuery] = useState("")
  const [formOpen, setFormOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return trades.filter((trade) => {
      if (filter !== "all" && trade.status !== filter) return false
      if (kindFilter === "real" && trade.isHypothetical) return false
      if (kindFilter === "hypothetical" && !trade.isHypothetical) return false
      if (!q) return true
      return [trade.ticker, trade.title ?? "", ...trade.tags].join(" ").toLowerCase().includes(q)
    })
  }, [trades, filter, kindFilter, query])

  async function loadTrades() {
    if (preview) return
    try {
      setError(null)
      const res = await fetch("/api/trades")
      if (!res.ok) throw new Error("Failed to load trades")
      const data = (await res.json()) as { trades: TradeListItem[]; stats: TradeStats }
      setTrades(data.trades)
      setStats(data.stats)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setLoading(false)
    }
  }

  async function saveTrade(draft: TradeDraft, images: File[]) {
    const payload = draftToPayload(draft)
    if (preview) {
      const next: TradeListItem = {
        id: `preview-${Date.now()}`,
        ...payload,
        title: payload.title,
        timeframe: payload.timeframe,
        closedAt: payload.closedAt,
        thesis: payload.thesis,
        tags: payload.tags,
        pnlOverridden: payload.pnlOverridden,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        holdDays: 0,
        updateCount: 0,
        imageCount: images.length,
        images: [],
        currency: payload.currency,
        direction: payload.direction,
        status: payload.status,
        openedAt: payload.openedAt,
        ticker: payload.ticker.toUpperCase(),
        positionSizeGbp: payload.positionSizeGbp,
        entryPrice: payload.entryPrice,
        stopLoss: payload.stopLoss,
        targetPrice: payload.targetPrice,
        exitPrice: payload.exitPrice,
        pnlGbp: payload.pnlGbp,
        pnlPct: payload.pnlPct,
        isHypothetical: payload.isHypothetical,
        hypotheticalOutcome: payload.hypotheticalOutcome,
        resolvedHypotheticalOutcome: resolveHypotheticalOutcome({
          isHypothetical: payload.isHypothetical,
          status: payload.status,
          hypotheticalOutcome: payload.hypotheticalOutcome,
          pnlGbp: payload.pnlGbp,
          pnlPct: payload.pnlPct,
        }),
      }
      setTrades((current) => {
        const list = [next, ...current]
        setStats(statsFrom(list))
        return list
      })
      setFormOpen(false)
      return
    }

    const res = await fetch("/api/trades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? "Could not save trade")
    }
    const created = (await res.json()) as { id: string }
    for (const file of images) {
      const formData = new FormData()
      formData.append("file", file)
      const upload = await fetch(`/api/trades/${created.id}/images`, { method: "POST", body: formData })
      if (!upload.ok) throw new Error("Trade saved, but a chart image failed to upload")
    }
    setFormOpen(false)
    await loadTrades()
    router.push(`${detailBasePath}/${created.id}`)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-text">Trades</h1>
          <p className="mt-1 text-sm text-muted">Journal high-timeframe investment and swing decisions</p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm text-bg-base transition-colors hover:bg-accent-hover"
        >
          + Log Trade
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Open Trades"
          value={String(stats.openCount)}
          hint={realCountHint("open", stats.hypotheticalOpenCount)}
        />
        <Stat
          label="Closed Trades"
          value={String(stats.closedCount)}
          hint={realCountHint("closed", stats.hypotheticalClosedCount)}
        />
        <Stat
          label="Realised P&L"
          value={formatGbp(stats.realisedPnlGbp)}
          hint="Real trades only"
          tone={stats.realisedPnlGbp > 0 ? "positive" : stats.realisedPnlGbp < 0 ? "negative" : undefined}
        />
        <Stat
          label="Win Rate"
          value={stats.winRate == null ? "—" : `${stats.winRate}%`}
          hint="Real trades only"
        />
      </div>

      <div className="rounded-2xl border border-border bg-bg-card px-4 py-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Hypothetical Record</p>
        <p className="mt-1 font-display text-xl font-medium text-text">
          {stats.hypotheticalSuccessful} successful · {stats.hypotheticalUnsuccessful} unsuccessful
        </p>
        <p className="mt-1 text-xs text-muted">
          {stats.hypotheticalSuccessful}W – {stats.hypotheticalUnsuccessful}L
          {stats.hypotheticalOpenCount > 0
            ? ` · ${stats.hypotheticalOpenCount} open`
            : " · none open"}
          {stats.hypotheticalWatchingCount > 0 ? ` · ${stats.hypotheticalWatchingCount} watching` : ""}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-4 rounded-xl bg-bg-hover p-1">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`rounded-lg px-2 py-2 text-sm transition-colors ${
                filter === item.value ? "bg-bg-card text-text shadow-sm" : "text-muted hover:text-text"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 rounded-xl bg-bg-hover p-1">
          {KIND_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setKindFilter(item.value)}
              className={`rounded-lg px-2 py-2 text-sm transition-colors ${
                kindFilter === item.value ? "bg-bg-card text-text shadow-sm" : "text-muted hover:text-text"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search ticker, title, or tag"
            className="w-full rounded-lg border border-border bg-bg-card py-2 pl-9 pr-3 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[...Array(4)].map((_, index) => (
            <div key={index} className="h-44 animate-pulse rounded-2xl bg-bg-card" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-negative/40 bg-negative/10 p-4 text-sm text-negative">
          {error}
        </div>
      )}

      {!loading && !error && trades.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-border bg-bg-card py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20">
            <TrendingUp className="text-accent" size={28} />
          </div>
          <div>
            <p className="font-semibold text-text">Log your first trade</p>
            <p className="mt-1 text-sm text-muted">Capture the thesis, levels, and later updates in one place.</p>
          </div>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover"
          >
            + Log Trade
          </button>
        </div>
      )}

      {!loading && !error && trades.length > 0 && visible.length === 0 && (
        <p className="py-10 text-center text-sm text-muted">No trades match these filters.</p>
      )}

      {!loading && visible.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible.map((trade) => (
            <TradeCard key={trade.id} trade={trade} href={`${detailBasePath}/${trade.id}`} />
          ))}
        </div>
      )}

      <TradeForm
        key={formOpen ? "create" : "closed"}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSave={saveTrade}
      />
    </div>
  )
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint?: string
  tone?: "positive" | "negative"
}) {
  return (
    <div className="rounded-2xl border border-border bg-bg-card px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p
        className={`mt-1 font-display text-xl font-medium ${
          tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-text"
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
    </div>
  )
}

function realCountHint(kind: "open" | "closed", hypotheticalCount: number): string {
  if (hypotheticalCount <= 0) return "Real trades"
  return `Real trades · ${hypotheticalCount} hypothetical ${kind}`
}

function statsFrom(trades: TradeListItem[]): TradeStats {
  return computeTradeStats(trades)
}
