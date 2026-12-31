"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ImagePlus, X } from "lucide-react"
import { calculateTradePnl } from "@/lib/trades/pnl"
import { TRADE_TIMEFRAMES, todayIsoDate } from "@/lib/trades/format"
import type { Trade, TradeImage } from "./types"

const inputClass =
  "w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
const labelClass = "block text-xs font-medium text-muted mb-1.5 uppercase tracking-wide"

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]

interface PendingImage {
  file: File
  url: string
}

export interface TradeDraft {
  ticker: string
  title: string
  direction: "long" | "short"
  status: "open" | "closed" | "watching"
  timeframe: string
  openedAt: string
  closedAt: string
  positionSizeGbp: string
  entryPrice: string
  stopLoss: string
  targetPrice: string
  exitPrice: string
  currency: string
  pnlGbp: string
  pnlPct: string
  pnlOverridden: boolean
  tags: string
  thesis: string
  isHypothetical: boolean
  hypotheticalOutcome: "" | "successful" | "unsuccessful"
}

export function emptyTradeDraft(): TradeDraft {
  return {
    ticker: "",
    title: "",
    direction: "long",
    status: "open",
    timeframe: "Multi-week",
    openedAt: todayIsoDate(),
    closedAt: "",
    positionSizeGbp: "",
    entryPrice: "",
    stopLoss: "",
    targetPrice: "",
    exitPrice: "",
    currency: "USD",
    pnlGbp: "",
    pnlPct: "",
    pnlOverridden: false,
    tags: "",
    thesis: "",
    isHypothetical: false,
    hypotheticalOutcome: "",
  }
}

export function draftFromTrade(trade: Trade): TradeDraft {
  return {
    ticker: trade.ticker,
    title: trade.title ?? "",
    direction: trade.direction,
    status: trade.status,
    timeframe: trade.timeframe ?? "",
    openedAt: trade.openedAt,
    closedAt: trade.closedAt ?? "",
    positionSizeGbp: numberToInput(trade.positionSizeGbp),
    entryPrice: numberToInput(trade.entryPrice),
    stopLoss: numberToInput(trade.stopLoss),
    targetPrice: numberToInput(trade.targetPrice),
    exitPrice: numberToInput(trade.exitPrice),
    currency: trade.currency,
    pnlGbp: numberToInput(trade.pnlGbp),
    pnlPct: numberToInput(trade.pnlPct),
    pnlOverridden: trade.pnlOverridden,
    tags: trade.tags.join(", "),
    thesis: trade.thesis ?? "",
    isHypothetical: trade.isHypothetical,
    hypotheticalOutcome: trade.hypotheticalOutcome ?? "",
  }
}

export function draftToPayload(draft: TradeDraft) {
  return {
    ticker: draft.ticker.trim(),
    title: draft.title.trim() || null,
    direction: draft.direction,
    status: draft.status,
    timeframe: draft.timeframe.trim() || null,
    openedAt: draft.openedAt,
    closedAt: draft.closedAt || null,
    positionSizeGbp: parseOptionalNumber(draft.positionSizeGbp),
    entryPrice: parseOptionalNumber(draft.entryPrice),
    stopLoss: parseOptionalNumber(draft.stopLoss),
    targetPrice: parseOptionalNumber(draft.targetPrice),
    exitPrice: parseOptionalNumber(draft.exitPrice),
    currency: draft.currency.trim() || "USD",
    pnlGbp: parseOptionalNumber(draft.pnlGbp),
    pnlPct: parseOptionalNumber(draft.pnlPct),
    pnlOverridden: draft.pnlOverridden,
    tags: draft.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    thesis: draft.thesis.trim() || null,
    isHypothetical: draft.isHypothetical,
    hypotheticalOutcome:
      draft.isHypothetical && draft.hypotheticalOutcome ? draft.hypotheticalOutcome : null,
  }
}

export function TradeForm({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean
  initial?: Trade | null
  onClose: () => void
  onSave: (draft: TradeDraft, images: File[], removedImageIds: string[]) => Promise<void> | void
}) {
  const [draft, setDraft] = useState<TradeDraft>(() =>
    initial ? draftFromTrade(initial) : emptyTradeDraft()
  )
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const [existingImages, setExistingImages] = useState<TradeImage[]>(initial?.images ?? [])
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pendingRef = useRef<PendingImage[]>([])
  const editing = Boolean(initial)

  useEffect(() => {
    pendingRef.current = pendingImages
  }, [pendingImages])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open, onClose])

  useEffect(() => {
    return () => {
      pendingRef.current.forEach((img) => URL.revokeObjectURL(img.url))
    }
  }, [])

  const calculated = useMemo(
    () =>
      calculateTradePnl({
        direction: draft.direction,
        entryPrice: parseOptionalNumber(draft.entryPrice),
        exitPrice: parseOptionalNumber(draft.exitPrice),
        positionSizeGbp: parseOptionalNumber(draft.positionSizeGbp),
      }),
    [draft.direction, draft.entryPrice, draft.exitPrice, draft.positionSizeGbp]
  )

  const pnlGbpValue =
    draft.pnlOverridden || !calculated ? draft.pnlGbp : String(calculated.pnlGbp)
  const pnlPctValue =
    draft.pnlOverridden || !calculated ? draft.pnlPct : String(calculated.pnlPct)

  if (!open) return null

  function patch(partial: Partial<TradeDraft>) {
    setDraft((current) => ({ ...current, ...partial }))
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList) return
    const next: PendingImage[] = []
    for (const file of Array.from(fileList)) {
      const isImage = file.type.startsWith("image/") || ACCEPTED_IMAGE_TYPES.includes(file.type)
      if (!isImage) {
        setError("Only image files can be attached.")
        continue
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError(`"${file.name}" is larger than 10 MB.`)
        continue
      }
      next.push({ file, url: URL.createObjectURL(file) })
    }
    if (next.length > 0) {
      setPendingImages((prev) => [...prev, ...next])
      setError(null)
    }
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft.ticker.trim()) {
      setError("Ticker is required")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(
        {
          ...draft,
          pnlGbp: pnlGbpValue,
          pnlPct: pnlPctValue,
        },
        pendingImages.map((img) => img.file),
        removedImageIds
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save trade")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-trade-title"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-bg-card shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="log-trade-title" className="font-display text-lg font-medium text-text">
            {editing ? "Edit trade" : "Log trade"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg-hover hover:text-text"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <div className="rounded-lg border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-negative">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Asset / Ticker">
                <input
                  value={draft.ticker}
                  onChange={(event) => patch({ ticker: event.target.value.toUpperCase() })}
                  placeholder="SOXL"
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Title">
                <input
                  value={draft.title}
                  onChange={(event) => patch({ title: event.target.value })}
                  placeholder="Optional name"
                  className={inputClass}
                />
              </Field>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-bg-base px-3 py-3">
              <input
                type="checkbox"
                checked={draft.isHypothetical}
                onChange={(event) =>
                  patch({
                    isHypothetical: event.target.checked,
                    hypotheticalOutcome: event.target.checked ? draft.hypotheticalOutcome : "",
                  })
                }
                className="mt-0.5"
              />
              <span>
                <span className="block text-sm font-medium text-text">Hypothetical (paper trade)</span>
                <span className="mt-0.5 block text-xs text-muted">
                  Track the setup with fake money. Paper P&amp;L stays out of realised results.
                </span>
              </span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Direction">
                <select
                  value={draft.direction}
                  onChange={(event) => patch({ direction: event.target.value as TradeDraft["direction"] })}
                  className={inputClass}
                >
                  <option value="long">Long</option>
                  <option value="short">Short</option>
                </select>
              </Field>
              <Field label="Status">
                <select
                  value={draft.status}
                  onChange={(event) => patch({ status: event.target.value as TradeDraft["status"] })}
                  className={inputClass}
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                  <option value="watching">Watching</option>
                </select>
              </Field>
              <Field label="Timeframe">
                <input
                  list="trade-timeframes"
                  value={draft.timeframe}
                  onChange={(event) => patch({ timeframe: event.target.value })}
                  placeholder="Multi-week"
                  className={inputClass}
                />
                <datalist id="trade-timeframes">
                  {TRADE_TIMEFRAMES.map((value) => (
                    <option key={value} value={value} />
                  ))}
                </datalist>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Opened">
                <input
                  type="date"
                  value={draft.openedAt}
                  onChange={(event) => patch({ openedAt: event.target.value })}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Closed">
                <input
                  type="date"
                  value={draft.closedAt}
                  onChange={(event) => patch({ closedAt: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Size (£)">
                <input
                  inputMode="decimal"
                  value={draft.positionSizeGbp}
                  onChange={(event) => patch({ positionSizeGbp: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Currency">
                <input
                  value={draft.currency}
                  onChange={(event) => patch({ currency: event.target.value.toUpperCase() })}
                  className={inputClass}
                />
              </Field>
              <Field label="Entry">
                <input
                  inputMode="decimal"
                  value={draft.entryPrice}
                  onChange={(event) => patch({ entryPrice: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Stop / Invalidation">
                <input
                  inputMode="decimal"
                  value={draft.stopLoss}
                  onChange={(event) => patch({ stopLoss: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Target">
                <input
                  inputMode="decimal"
                  value={draft.targetPrice}
                  onChange={(event) => patch({ targetPrice: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Exit">
                <input
                  inputMode="decimal"
                  value={draft.exitPrice}
                  onChange={(event) => patch({ exitPrice: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>

            {draft.isHypothetical && draft.status === "closed" && (
              <Field label="Hypothetical outcome">
                <select
                  value={draft.hypotheticalOutcome}
                  onChange={(event) =>
                    patch({
                      hypotheticalOutcome: event.target.value as TradeDraft["hypotheticalOutcome"],
                    })
                  }
                  className={inputClass}
                >
                  <option value="">From paper P&amp;L</option>
                  <option value="successful">Successful</option>
                  <option value="unsuccessful">Unsuccessful</option>
                </select>
                <p className="mt-1.5 text-xs text-muted">
                  Leave this on paper P&amp;L to count a gain as successful and a loss as unsuccessful.
                  Pick an outcome when the trade closes without a £ figure.
                </p>
              </Field>
            )}

            <div className="rounded-xl border border-border bg-bg-base p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">
                  {draft.isHypothetical ? "Paper P&L" : "P&L"}
                </p>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={draft.pnlOverridden}
                    onChange={(event) => patch({ pnlOverridden: event.target.checked })}
                  />
                  Override calculated P&amp;L
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={draft.isHypothetical ? "Paper P&L (£)" : "P&L (£)"}>
                  <input
                    inputMode="decimal"
                    value={pnlGbpValue}
                    onChange={(event) => patch({ pnlGbp: event.target.value, pnlOverridden: true })}
                    className={inputClass}
                  />
                </Field>
                <Field label={draft.isHypothetical ? "Paper P&L (%)" : "P&L (%)"}>
                  <input
                    inputMode="decimal"
                    value={pnlPctValue}
                    onChange={(event) => patch({ pnlPct: event.target.value, pnlOverridden: true })}
                    className={inputClass}
                  />
                </Field>
              </div>
              <p className="mt-2 text-xs text-muted">
                {calculated && !draft.pnlOverridden
                  ? "Calculated from entry, exit, size, and direction."
                  : draft.isHypothetical
                    ? "Enter paper P&L whenever you want to override the calculation. This never counts toward realised P&L."
                    : "Enter exact realised or unrealised P&L whenever you want to override the calculation."}
              </p>
            </div>

            <Field label="Tags">
              <input
                value={draft.tags}
                onChange={(event) => patch({ tags: event.target.value })}
                placeholder="semis, swing, high-beta"
                className={inputClass}
              />
            </Field>

            <Field label="Initial thesis">
              <textarea
                value={draft.thesis}
                onChange={(event) => patch({ thesis: event.target.value })}
                rows={4}
                placeholder="Why this trade, what would invalidate it, and the plan."
                className={inputClass}
              />
            </Field>

            <div>
              <p className={labelClass}>Chart images</p>
              <div className="flex flex-wrap gap-2">
                {existingImages.map((image) => (
                  <div key={image.id} className="relative h-16 w-16 overflow-hidden rounded-lg border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/trades/images/${image.id}`}
                      alt={image.displayName}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setExistingImages((prev) => prev.filter((item) => item.id !== image.id))
                        setRemovedImageIds((prev) => [...prev, image.id])
                      }}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                      aria-label={`Remove ${image.displayName}`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
                {pendingImages.map((image) => (
                  <div key={image.url} className="relative h-16 w-16 overflow-hidden rounded-lg border border-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(image.url)
                        setPendingImages((prev) => prev.filter((item) => item.url !== image.url))
                      }}
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                      aria-label="Remove pending image"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-border-strong text-muted hover:bg-bg-hover hover:text-text"
                >
                  <ImagePlus size={18} />
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => addFiles(event.target.files)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm text-text hover:bg-bg-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Log trade"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  )
}

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function numberToInput(value: number | null): string {
  return value == null ? "" : String(value)
}
