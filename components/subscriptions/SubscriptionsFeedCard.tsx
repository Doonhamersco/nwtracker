"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/Card"
import { Copy, RefreshCw } from "lucide-react"

type FeedAccess = {
  token: string
  url: string
}

export function SubscriptionsFeedCard() {
  const [access, setAccess] = useState<FeedAccess | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch("/api/subscriptions/feed-access")
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load the subscriptions feed URL")
        return (await res.json()) as FeedAccess
      })
      .then((data) => {
        if (!cancelled) setAccess(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load the subscriptions feed URL")
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function copyUrl() {
    if (!access?.url) return
    try {
      await navigator.clipboard.writeText(access.url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError("Could not copy the feed URL")
    }
  }

  async function regenerate() {
    const confirmed = window.confirm(
      "Regenerate the subscriptions feed URL? The current URL will stop working in the Subscriptions app."
    )
    if (!confirmed) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/subscriptions/feed-access", { method: "POST" })
      if (!res.ok) throw new Error("Could not regenerate the feed URL")
      const data = (await res.json()) as FeedAccess
      setAccess(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not regenerate the feed URL")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-base font-semibold text-text">Subscriptions app sync</h2>
          <p className="mt-1 text-sm text-muted">
            Copy this read-only feed URL into the Subscriptions Calendar app. Adding,
            editing, cancelling, or deleting an expense here updates the feed automatically.
          </p>
        </div>

        {access ? (
          <code className="block overflow-x-auto rounded-2xl border border-border bg-bg-base px-3 py-2 text-xs text-text break-all">
            {access.url}
          </code>
        ) : (
          <div className="h-10 animate-pulse rounded-2xl bg-bg-hover" />
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copyUrl()}
            disabled={!access}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            <Copy size={14} />
            {copied ? "Copied" : "Copy Subscriptions Feed URL"}
          </button>
          <button
            type="button"
            onClick={() => void regenerate()}
            disabled={busy || !access}
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-bg-hover disabled:opacity-60"
          >
            <RefreshCw size={14} />
            Regenerate
          </button>
        </div>

        {error && (
          <p className="text-sm text-negative" role="alert">
            {error}
          </p>
        )}
      </div>
    </Card>
  )
}
