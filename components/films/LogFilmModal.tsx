"use client"

import { useEffect, useMemo, useState } from "react"
import { Heart, Search, X } from "lucide-react"
import { FilmPoster } from "./FilmPoster"
import { StarRatingInput } from "./StarRating"
import type { FilmDraft, FilmLog, FilmSearchHit } from "./types"

const inputClass =
  "w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
const labelClass = "block text-xs font-medium text-muted mb-1.5 uppercase tracking-wide"

function todayIsoDate() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

export function emptyDraft(): FilmDraft {
  return {
    title: "",
    releaseYear: "",
    posterUrl: "",
    watchedDate: todayIsoDate(),
    rating: null,
    liked: false,
    rewatch: false,
    tags: [],
    review: "",
  }
}

export function draftFromFilm(film: FilmLog): FilmDraft {
  return {
    title: film.title,
    releaseYear: film.releaseYear != null ? String(film.releaseYear) : "",
    posterUrl: film.posterUrl ?? "",
    watchedDate: film.watchedDate,
    rating: film.rating,
    liked: film.liked,
    rewatch: film.rewatch,
    tags: film.tags,
    review: film.review ?? "",
  }
}

export function LogFilmModal({
  open,
  initial,
  knownTags,
  previewSearch,
  onClose,
  onSave,
}: {
  open: boolean
  initial?: FilmLog | null
  knownTags: string[]
  previewSearch?: FilmSearchHit[]
  onClose: () => void
  onSave: (draft: FilmDraft) => Promise<void> | void
}) {
  const [draft, setDraft] = useState<FilmDraft>(() =>
    initial ? draftFromFilm(initial) : emptyDraft()
  )
  const [query, setQuery] = useState(initial?.title ?? "")
  const [hits, setHits] = useState<FilmSearchHit[]>(previewSearch ?? [])
  const [searching, setSearching] = useState(false)
  const [tagInput, setTagInput] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editing = Boolean(initial)
  const shownHits =
    previewSearch ?? (query.trim().length < 2 ? [] : hits)

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open || previewSearch) return
    const term = query.trim()
    if (term.length < 2) return
    const handle = window.setTimeout(() => {
      setSearching(true)
      void fetch(`/api/films/search?q=${encodeURIComponent(term)}`)
        .then(async (res) => {
          if (!res.ok) throw new Error("Search failed")
          const data = (await res.json()) as { results: FilmSearchHit[] }
          setHits(data.results)
        })
        .catch(() => setHits([]))
        .finally(() => setSearching(false))
    }, 280)
    return () => window.clearTimeout(handle)
  }, [query, open, previewSearch])

  const unusedTags = useMemo(
    () => knownTags.filter((tag) => !draft.tags.some((item) => item.toLowerCase() === tag.toLowerCase())),
    [knownTags, draft.tags]
  )

  if (!open) return null

  function applyHit(hit: FilmSearchHit) {
    setDraft((current) => ({
      ...current,
      title: hit.title,
      releaseYear: hit.year != null ? String(hit.year) : current.releaseYear,
      posterUrl: hit.posterUrl ?? current.posterUrl,
    }))
    setQuery(hit.title)
    setHits([])
  }

  function addTag(raw: string) {
    const tag = raw.trim().replace(/\s+/g, " ")
    if (!tag) return
    setDraft((current) =>
      current.tags.some((item) => item.toLowerCase() === tag.toLowerCase())
        ? current
        : { ...current, tags: [...current.tags, tag] }
    )
    setTagInput("")
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!draft.title.trim()) {
      setError("Title is required")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(draft)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save film")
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
        aria-labelledby="log-film-title"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-bg-card shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="log-film-title" className="font-display text-lg font-medium text-text">
            {editing ? "Edit film" : "Log a film"}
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

            <div>
              <label className={labelClass}>Search films</label>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Title, e.g. Inception"
                  className={`${inputClass} pl-9`}
                />
              </div>
              {searching && <p className="mt-2 text-xs text-muted">Looking up posters…</p>}
              {shownHits.length > 0 && (
                <ul className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-border">
                  {shownHits.map((hit) => (
                    <li key={hit.id}>
                      <button
                        type="button"
                        onClick={() => applyHit(hit)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-bg-hover"
                      >
                        <FilmPoster
                          title={hit.title}
                          year={hit.year}
                          posterUrl={hit.posterUrl}
                          className="w-8 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-text">{hit.title}</span>
                          <span className="text-xs text-muted">{hit.year ?? "Year unknown"}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-[88px_1fr] gap-4">
              <FilmPoster
                title={draft.title || "Untitled"}
                year={draft.releaseYear ? Number(draft.releaseYear) : null}
                posterUrl={draft.posterUrl || null}
              />
              <div className="space-y-3">
                <div>
                  <label className={labelClass}>Title</label>
                  <input
                    value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                    className={inputClass}
                    required
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Year</label>
                    <input
                      value={draft.releaseYear}
                      onChange={(event) => setDraft({ ...draft, releaseYear: event.target.value })}
                      inputMode="numeric"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Watched</label>
                    <input
                      type="date"
                      value={draft.watchedDate}
                      onChange={(event) => setDraft({ ...draft, watchedDate: event.target.value })}
                      className={inputClass}
                      required
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className={labelClass}>Poster URL</label>
              <input
                value={draft.posterUrl}
                onChange={(event) => setDraft({ ...draft, posterUrl: event.target.value })}
                placeholder="Paste a poster image URL, or leave blank"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Rating</label>
              <StarRatingInput
                value={draft.rating}
                onChange={(rating) => setDraft({ ...draft, rating })}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, liked: !draft.liked })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
                  draft.liked
                    ? "border-rose-200 bg-rose-50 text-rose-600"
                    : "border-border text-muted hover:bg-bg-hover"
                }`}
              >
                <Heart size={14} fill={draft.liked ? "currentColor" : "none"} />
                Liked
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, rewatch: !draft.rewatch })}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  draft.rewatch
                    ? "border-accent/30 bg-accent/10 text-accent"
                    : "border-border text-muted hover:bg-bg-hover"
                }`}
              >
                Rewatch
              </button>
            </div>

            <div>
              <label className={labelClass}>Tags</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {draft.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, tags: draft.tags.filter((item) => item !== tag) })
                    }
                    className="rounded-full bg-accent/10 px-2.5 py-1 text-xs text-accent"
                  >
                    {tag} ×
                  </button>
                ))}
              </div>
              <input
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === ",") {
                    event.preventDefault()
                    addTag(tagInput)
                  }
                }}
                placeholder="Add a tag and press Enter"
                className={inputClass}
              />
              {unusedTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {unusedTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addTag(tag)}
                      className="rounded-full border border-border px-2.5 py-1 text-xs text-muted hover:bg-bg-hover hover:text-text"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className={labelClass}>Review</label>
              <textarea
                value={draft.review}
                onChange={(event) => setDraft({ ...draft, review: event.target.value })}
                rows={4}
                placeholder="Optional notes or a full review"
                className={`${inputClass} resize-none`}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border px-4 py-2 text-sm text-muted hover:bg-bg-hover hover:text-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Save film"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function draftToPayload(draft: FilmDraft) {
  const year = draft.releaseYear.trim() ? Number(draft.releaseYear) : null
  return {
    title: draft.title.trim(),
    releaseYear: year != null && Number.isFinite(year) ? year : null,
    posterUrl: draft.posterUrl.trim() || null,
    watchedDate: draft.watchedDate,
    rating: draft.rating,
    liked: draft.liked,
    rewatch: draft.rewatch,
    tags: draft.tags,
    review: draft.review.trim() || null,
  }
}
