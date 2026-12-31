"use client"

import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ImagePlus, Pencil, Trash2 } from "lucide-react"
import { formatHoldDuration } from "@/lib/trades/duration"
import {
  TRADE_UPDATE_LABELS,
  directionLabel,
  formatLevel,
  formatTradeDate,
  formatTradeDateTime,
  formatTradePnlGbp,
  formatTradePnlPct,
  hypotheticalOutcomeLabel,
  nowDateTimeLocal,
  pnlTone,
  statusLabel,
  toDateTimeLocal,
} from "@/lib/trades/format"
import { resolveHypotheticalOutcome } from "@/lib/trades/hypothetical"
import { ImageLightbox } from "./ImageLightbox"
import { TradeForm, draftToPayload, type TradeDraft } from "./TradeForm"
import type { Trade, TradeImage, TradeUpdate } from "./types"
import type { TradeUpdateType } from "@/db/schema"

const inputClass =
  "w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
const labelClass = "block text-xs font-medium text-muted mb-1.5 uppercase tracking-wide"

export function TradeDetailClient({
  initialTrade,
  preview = false,
  backHref = "/trades",
}: {
  initialTrade: Trade
  preview?: boolean
  backHref?: string
}) {
  const router = useRouter()
  const [trade, setTrade] = useState(initialTrade)
  const [editOpen, setEditOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeOutcome, setCloseOutcome] = useState<"" | "successful" | "unsuccessful">("")
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)
  const [editingUpdate, setEditingUpdate] = useState<TradeUpdate | null>(null)
  const [error, setError] = useState<string | null>(null)

  const thesisImages = trade.images

  async function reload() {
    if (preview) return
    const res = await fetch(`/api/trades/${trade.id}`)
    if (!res.ok) throw new Error("Failed to reload trade")
    setTrade((await res.json()) as Trade)
  }

  async function saveTrade(draft: TradeDraft, images: File[], removedImageIds: string[]) {
    if (preview) {
      const payload = draftToPayload(draft)
      setTrade((current) => ({
        ...current,
        ...payload,
        ticker: draft.ticker.toUpperCase(),
        resolvedHypotheticalOutcome: resolveHypotheticalOutcome({
          isHypothetical: payload.isHypothetical,
          status: payload.status,
          hypotheticalOutcome: payload.hypotheticalOutcome,
          pnlGbp: payload.pnlGbp,
          pnlPct: payload.pnlPct,
        }),
      }))
      setEditOpen(false)
      return
    }
    const res = await fetch(`/api/trades/${trade.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draftToPayload(draft)),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? "Could not update trade")
    }
    for (const id of removedImageIds) {
      await fetch(`/api/trades/images/${id}`, { method: "DELETE" })
    }
    for (const file of images) {
      const formData = new FormData()
      formData.append("file", file)
      const upload = await fetch(`/api/trades/${trade.id}/images`, { method: "POST", body: formData })
      if (!upload.ok) throw new Error("Could not upload a chart image")
    }
    setEditOpen(false)
    await reload()
  }

  async function closeTrade(outcome: "" | "successful" | "unsuccessful" = "") {
    if (preview) {
      setTrade((current) => {
        const next = {
          ...current,
          status: "closed" as const,
          closedAt: current.closedAt ?? current.openedAt,
          hypotheticalOutcome: current.isHypothetical && outcome ? outcome : current.hypotheticalOutcome,
        }
        return {
          ...next,
          resolvedHypotheticalOutcome: resolveHypotheticalOutcome(next),
        }
      })
      setCloseOpen(false)
      return
    }
    const res = await fetch(`/api/trades/${trade.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "closed",
        ...(trade.isHypothetical ? { hypotheticalOutcome: outcome || null } : {}),
      }),
    })
    if (!res.ok) throw new Error("Could not close trade")
    setCloseOpen(false)
    await reload()
  }

  async function deleteTrade() {
    if (!window.confirm("Delete this trade and its journal?")) return
    if (preview) {
      router.push(backHref)
      return
    }
    const res = await fetch(`/api/trades/${trade.id}`, { method: "DELETE" })
    if (!res.ok && res.status !== 204) throw new Error("Could not delete trade")
    router.push(backHref)
  }

  async function saveUpdate(
    payload: {
      type: TradeUpdateType
      occurredAt: string
      content: string
      priceSnapshot: number | null
      pnlGbpSnapshot: number | null
      pnlPctSnapshot: number | null
    },
    files: File[],
    updateId?: string
  ) {
    if (preview) {
      const nextUpdate: TradeUpdate = {
        id: updateId ?? `preview-update-${Date.now()}`,
        tradeId: trade.id,
        ...payload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        images: [],
      }
      setTrade((current) => ({
        ...current,
        updates: updateId
          ? current.updates.map((item) => (item.id === updateId ? { ...item, ...nextUpdate, images: item.images } : item))
          : [...current.updates, nextUpdate],
        updateCount: updateId ? current.updateCount : current.updateCount + 1,
      }))
      setEditingUpdate(null)
      return
    }

    const res = await fetch(
      updateId ? `/api/trades/${trade.id}/updates/${updateId}` : `/api/trades/${trade.id}/updates`,
      {
        method: updateId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    )
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? "Could not save journal update")
    }
    const saved = (await res.json()) as TradeUpdate
    for (const file of files) {
      const formData = new FormData()
      formData.append("file", file)
      formData.append("updateId", saved.id)
      const upload = await fetch(`/api/trades/${trade.id}/images`, { method: "POST", body: formData })
      if (!upload.ok) throw new Error("Update saved, but a chart image failed to upload")
    }
    setEditingUpdate(null)
    await reload()
  }

  async function deleteUpdate(updateId: string) {
    if (!window.confirm("Delete this journal update?")) return
    if (preview) {
      setTrade((current) => ({
        ...current,
        updates: current.updates.filter((item) => item.id !== updateId),
        updateCount: Math.max(0, current.updateCount - 1),
      }))
      return
    }
    const res = await fetch(`/api/trades/${trade.id}/updates/${updateId}`, { method: "DELETE" })
    if (!res.ok && res.status !== 204) throw new Error("Could not delete update")
    await reload()
  }

  async function deleteImage(imageId: string) {
    if (preview) {
      setTrade((current) => ({
        ...current,
        images: current.images.filter((image) => image.id !== imageId),
        updates: current.updates.map((update) => ({
          ...update,
          images: update.images.filter((image) => image.id !== imageId),
        })),
        imageCount: Math.max(0, current.imageCount - 1),
      }))
      return
    }
    const res = await fetch(`/api/trades/images/${imageId}`, { method: "DELETE" })
    if (!res.ok && res.status !== 204) throw new Error("Could not delete image")
    await reload()
  }

  function imageSrc(image: TradeImage) {
    return preview ? image.id : `/api/trades/images/${image.id}`
  }

  return (
    <div className="flex flex-col gap-5">
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft size={14} />
        All trades
      </Link>

      {error && (
        <div className="rounded-2xl border border-negative/40 bg-negative/10 p-4 text-sm text-negative">{error}</div>
      )}

      <section className="rounded-2xl border border-border bg-bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-3xl font-medium tracking-tight text-text">{trade.ticker}</h1>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${trade.direction === "short" ? "bg-negative/10 text-negative" : "bg-positive/10 text-positive"}`}>
                {directionLabel(trade.direction)}
              </span>
              <span className="rounded-full bg-bg-hover px-2 py-0.5 text-[11px] font-medium text-muted">
                {statusLabel(trade.status)}
              </span>
              {trade.isHypothetical && (
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                  Hypothetical
                </span>
              )}
              {trade.isHypothetical && hypotheticalOutcomeLabel(trade.resolvedHypotheticalOutcome) && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    trade.resolvedHypotheticalOutcome === "successful"
                      ? "bg-completed-bg text-completed"
                      : "bg-missed-bg text-missed"
                  }`}
                >
                  {hypotheticalOutcomeLabel(trade.resolvedHypotheticalOutcome)}
                </span>
              )}
            </div>
            {trade.title && <p className="mt-1 text-sm text-muted">{trade.title}</p>}
            <p className="mt-2 text-xs text-muted">
              {[trade.timeframe, formatHoldDuration(trade.holdDays), `Opened ${formatTradeDate(trade.openedAt)}`]
                .filter(Boolean)
                .join(" · ")}
              {trade.closedAt ? ` · Closed ${formatTradeDate(trade.closedAt)}` : ""}
            </p>
          </div>
          <div className={`text-left sm:text-right ${pnlTone(trade.pnlGbp ?? trade.pnlPct)}`}>
            {trade.isHypothetical && (
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Paper P&amp;L</p>
            )}
            <p className="font-display text-2xl font-medium">{formatTradePnlGbp(trade.pnlGbp)}</p>
            <p className="text-sm">{formatTradePnlPct(trade.pnlPct)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Level label="Entry" value={formatLevel(trade.entryPrice, trade.currency)} />
          <Level label="Stop / Invalidation" value={formatLevel(trade.stopLoss, trade.currency)} />
          <Level label="Target" value={formatLevel(trade.targetPrice, trade.currency)} />
          <Level label="Exit" value={formatLevel(trade.exitPrice, trade.currency)} />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="rounded-lg border border-border-strong px-3 py-1.5 text-sm text-text hover:bg-bg-hover"
          >
            Edit
          </button>
          {trade.status !== "closed" && (
            <button
              type="button"
              onClick={() => {
                if (trade.isHypothetical) {
                  setCloseOutcome(trade.hypotheticalOutcome ?? "")
                  setCloseOpen(true)
                  return
                }
                void closeTrade().catch((err) => setError(err.message))
              }}
              className="rounded-lg bg-accent px-3 py-1.5 text-sm text-bg-base hover:bg-accent-hover"
            >
              Close
            </button>
          )}
          <button
            type="button"
            onClick={() => void deleteTrade().catch((err) => setError(err.message))}
            className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-negative/10 hover:text-negative"
          >
            Delete
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-bg-card p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Original thesis</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-text">
          {trade.thesis || "No original thesis was recorded."}
        </p>
        {thesisImages.length > 0 && (
          <ImageStrip
            images={thesisImages}
            srcFor={imageSrc}
            onOpen={(image) => setLightbox({ src: imageSrc(image), alt: image.displayName })}
            onRemove={(image) => void deleteImage(image.id).catch((err) => setError(err.message))}
          />
        )}
      </section>

      <section className="rounded-2xl border border-border bg-bg-card p-5">
        <h2 className="font-display text-lg font-medium text-text">Journal</h2>
        <p className="mt-1 text-sm text-muted">Timestamped thoughts, thesis changes, scaling, and exits.</p>
        <div className="mt-4">
          <JournalComposer
            key={editingUpdate?.id ?? "new"}
            initial={editingUpdate}
            paper={trade.isHypothetical}
            onCancel={editingUpdate ? () => setEditingUpdate(null) : undefined}
            onSave={saveUpdate}
          />
        </div>

        <ol className="mt-6 space-y-4">
          {trade.updates.length === 0 && (
            <li className="text-sm text-muted">No journal updates yet.</li>
          )}
          {trade.updates.map((update) => (
            <li key={update.id} className="rounded-xl border border-border bg-bg-base p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${updateBadge(update.type)}`}>
                    {TRADE_UPDATE_LABELS[update.type]}
                  </span>
                  <p className="mt-1 text-xs text-muted">{formatTradeDateTime(update.occurredAt)}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingUpdate(update)}
                    className="rounded-lg p-1.5 text-muted hover:bg-bg-hover hover:text-text"
                    aria-label="Edit update"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteUpdate(update.id).catch((err) => setError(err.message))}
                    className="rounded-lg p-1.5 text-muted hover:bg-negative/10 hover:text-negative"
                    aria-label="Delete update"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-text">{update.content}</p>
              {(update.priceSnapshot != null || update.pnlGbpSnapshot != null || update.pnlPctSnapshot != null) && (
                <p className="mt-2 text-xs text-muted">
                  Snapshot
                  {update.priceSnapshot != null ? ` · ${formatLevel(update.priceSnapshot, trade.currency)}` : ""}
                  {update.pnlGbpSnapshot != null
                    ? ` · ${trade.isHypothetical ? "Paper " : ""}${formatTradePnlGbp(update.pnlGbpSnapshot)}`
                    : ""}
                  {update.pnlPctSnapshot != null ? ` · ${formatTradePnlPct(update.pnlPctSnapshot)}` : ""}
                </p>
              )}
              {update.images.length > 0 && (
                <ImageStrip
                  images={update.images}
                  srcFor={imageSrc}
                  onOpen={(image) => setLightbox({ src: imageSrc(image), alt: image.displayName })}
                  onRemove={(image) => void deleteImage(image.id).catch((err) => setError(err.message))}
                />
              )}
            </li>
          ))}
        </ol>
      </section>

      {closeOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
          <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => setCloseOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-hypothetical-title"
            className="relative z-10 w-full max-w-md rounded-t-3xl bg-bg-card p-5 shadow-xl sm:rounded-3xl"
          >
            <h2 id="close-hypothetical-title" className="font-display text-lg font-medium text-text">
              Close hypothetical trade
            </h2>
            <p className="mt-2 text-sm text-muted">
              Record whether this paper setup worked. Paper P&amp;L stays out of realised results.
            </p>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
                Outcome
              </span>
              <select
                value={closeOutcome}
                onChange={(event) =>
                  setCloseOutcome(event.target.value as "" | "successful" | "unsuccessful")
                }
                className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
              >
                <option value="">From paper P&amp;L</option>
                <option value="successful">Successful</option>
                <option value="unsuccessful">Unsuccessful</option>
              </select>
            </label>
            {trade.pnlGbp == null && trade.pnlPct == null && !closeOutcome && (
              <p className="mt-2 text-xs text-muted">
                No paper P&amp;L is recorded yet. Pick Successful or Unsuccessful so this trade can count
                in the hypothetical record.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCloseOpen(false)}
                className="rounded-lg border border-border-strong px-4 py-2 text-sm text-text hover:bg-bg-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void closeTrade(closeOutcome).catch((err) => setError(err.message))}
                className="rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover"
              >
                Close trade
              </button>
            </div>
          </div>
        </div>
      )}

      <TradeForm
        key={editOpen ? `edit-${trade.id}` : "closed"}
        open={editOpen}
        initial={trade}
        onClose={() => setEditOpen(false)}
        onSave={saveTrade}
      />
      {lightbox && <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  )
}

function JournalComposer({
  initial,
  paper = false,
  onSave,
  onCancel,
}: {
  initial: TradeUpdate | null
  paper?: boolean
  onSave: (
    payload: {
      type: TradeUpdateType
      occurredAt: string
      content: string
      priceSnapshot: number | null
      pnlGbpSnapshot: number | null
      pnlPctSnapshot: number | null
    },
    files: File[],
    updateId?: string
  ) => Promise<void>
  onCancel?: () => void
}) {
  const [type, setType] = useState<TradeUpdateType>(initial?.type ?? "thought")
  const [occurredAt, setOccurredAt] = useState(initial ? toDateTimeLocal(initial.occurredAt) : nowDateTimeLocal())
  const [content, setContent] = useState(initial?.content ?? "")
  const [priceSnapshot, setPriceSnapshot] = useState(initial?.priceSnapshot != null ? String(initial.priceSnapshot) : "")
  const [pnlGbpSnapshot, setPnlGbpSnapshot] = useState(initial?.pnlGbpSnapshot != null ? String(initial.pnlGbpSnapshot) : "")
  const [pnlPctSnapshot, setPnlPctSnapshot] = useState(initial?.pnlPctSnapshot != null ? String(initial.pnlPctSnapshot) : "")
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!content.trim()) {
      setError("Write the update before saving.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(
        {
          type,
          occurredAt,
          content: content.trim(),
          priceSnapshot: parseOptional(priceSnapshot),
          pnlGbpSnapshot: parseOptional(pnlGbpSnapshot),
          pnlPctSnapshot: parseOptional(pnlPctSnapshot),
        },
        files,
        initial?.id
      )
      if (!initial) {
        setContent("")
        setPriceSnapshot("")
        setPnlGbpSnapshot("")
        setPnlPctSnapshot("")
        setFiles([])
        setOccurredAt(nowDateTimeLocal())
        setType("thought")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save update")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border bg-bg-base p-4">
      {error && <p className="text-sm text-negative">{error}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label>
          <span className={labelClass}>Type</span>
          <select
            value={type}
            onChange={(event) => setType(event.target.value as TradeUpdateType)}
            className={inputClass}
          >
            <option value="thought">Thought</option>
            <option value="thesis_update">Thesis Update</option>
            <option value="scale">Scale In / Out</option>
            <option value="exit">Exit / Post-Mortem</option>
          </select>
        </label>
        <label>
          <span className={labelClass}>Timestamp</span>
          <input
            type="datetime-local"
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      <label>
        <span className={labelClass}>Content</span>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={4}
          className={inputClass}
          placeholder="What changed, what you noticed, or why you acted."
        />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label>
          <span className={labelClass}>Price</span>
          <input value={priceSnapshot} onChange={(event) => setPriceSnapshot(event.target.value)} className={inputClass} />
        </label>
        <label>
          <span className={labelClass}>{paper ? "Paper P&L £" : "P&L £"}</span>
          <input value={pnlGbpSnapshot} onChange={(event) => setPnlGbpSnapshot(event.target.value)} className={inputClass} />
        </label>
        <label>
          <span className={labelClass}>{paper ? "Paper P&L %" : "P&L %"}</span>
          <input value={pnlPctSnapshot} onChange={(event) => setPnlPctSnapshot(event.target.value)} className={inputClass} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {previews.map((preview) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={preview.url} src={preview.url} alt="" className="h-14 w-14 rounded-lg object-cover" />
        ))}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-lg border border-border-strong px-3 py-1.5 text-sm text-text hover:bg-bg-hover"
        >
          <ImagePlus size={14} />
          Charts
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) setFiles((current) => [...current, ...Array.from(event.target.files ?? [])])
            event.target.value = ""
          }}
        />
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-bg-hover">
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-accent px-3 py-1.5 text-sm text-bg-base hover:bg-accent-hover disabled:opacity-60"
        >
          {saving ? "Saving…" : initial ? "Save update" : "Add update"}
        </button>
      </div>
    </form>
  )
}

function ImageStrip({
  images,
  srcFor,
  onOpen,
  onRemove,
}: {
  images: TradeImage[]
  srcFor: (image: TradeImage) => string
  onOpen: (image: TradeImage) => void
  onRemove: (image: TradeImage) => void
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {images.map((image) => (
        <div key={image.id} className="relative">
          <button type="button" onClick={() => onOpen(image)} className="block h-20 w-20 overflow-hidden rounded-lg border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={srcFor(image)} alt={image.displayName} className="h-full w-full object-cover" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(image)}
            className="absolute -right-1 -top-1 rounded-full bg-bg-card p-0.5 text-muted shadow hover:text-negative"
            aria-label={`Remove ${image.displayName}`}
          >
            <Trash2 size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}

function Level({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-text">{value}</p>
    </div>
  )
}

function updateBadge(type: TradeUpdateType): string {
  if (type === "thesis_update") return "bg-accent/10 text-accent"
  if (type === "scale") return "bg-partial-bg text-partial"
  if (type === "exit") return "bg-completed-bg text-completed"
  return "bg-bg-hover text-muted"
}

function parseOptional(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}
