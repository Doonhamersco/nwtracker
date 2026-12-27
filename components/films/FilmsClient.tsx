"use client"

import { useMemo, useState } from "react"
import { AlignLeft, Clapperboard, Heart, RotateCcw, Search } from "lucide-react"
import { FilmDetailSheet } from "./FilmDetailSheet"
import { FilmPoster } from "./FilmPoster"
import { LogFilmModal, draftToPayload } from "./LogFilmModal"
import { FilmRatingDisplay } from "./FilmRating"
import type { FilmDraft, FilmLog, FilmSearchHit, FilmSort, FilmStats, FilmTab } from "./types"

const SORTS: Array<{ value: FilmSort; label: string }> = [
  { value: "newest", label: "Newest watched" },
  { value: "highest", label: "Highest rated" },
  { value: "lowest", label: "Lowest rated" },
  { value: "title", label: "Title" },
  { value: "liked", label: "Liked only" },
]

export function FilmsClient({
  initialFilms = [],
  initialTags = [],
  initialStats,
  previewFilms,
  previewSearch,
}: {
  initialFilms?: FilmLog[]
  initialTags?: string[]
  initialStats?: FilmStats
  previewFilms?: FilmLog[]
  previewSearch?: FilmSearchHit[]
}) {
  const preview = Boolean(previewFilms)
  const seed = previewFilms ?? initialFilms
  const [films, setFilms] = useState<FilmLog[]>(seed)
  const [knownTags, setKnownTags] = useState<string[]>(previewFilms ? tagsFrom(previewFilms) : initialTags)
  const [stats, setStats] = useState<FilmStats>(
    previewFilms ? statsFrom(previewFilms) : (initialStats ?? statsFrom(initialFilms))
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<FilmTab>("films")
  const [query, setQuery] = useState("")
  const [tag, setTag] = useState<string | null>(null)
  const [sort, setSort] = useState<FilmSort>("newest")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logOpen, setLogOpen] = useState(false)
  const [editing, setEditing] = useState<FilmLog | null>(null)

  const selected = films.find((film) => film.id === selectedId) ?? null

  async function loadFilms() {
    if (preview) return
    try {
      setError(null)
      const res = await fetch("/api/films")
      if (!res.ok) throw new Error("Failed to load films")
      const data = (await res.json()) as { films: FilmLog[]; tags: string[]; stats: FilmStats }
      setFilms(data.films)
      setKnownTags(data.tags)
      setStats(data.stats)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setLoading(false)
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = films.filter((film) => {
      if (tab === "reviews" && !film.review) return false
      if (tag && !film.tags.some((item) => item.toLowerCase() === tag.toLowerCase())) return false
      if (q && !film.title.toLowerCase().includes(q)) return false
      if (sort === "liked" && !film.liked) return false
      return true
    })
    return sortFilms(filtered, sort)
  }, [films, tab, tag, query, sort])

  async function saveDraft(draft: FilmDraft) {
    const payload = draftToPayload(draft)
    if (preview) {
      const nextFilm: FilmLog = {
        id: editing?.id ?? `preview-${Date.now()}`,
        ...payload,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      setFilms((current) => {
        const next = editing
          ? current.map((film) => (film.id === editing.id ? nextFilm : film))
          : [nextFilm, ...current]
        setKnownTags(tagsFrom(next))
        setStats(statsFrom(next))
        return next
      })
      setLogOpen(false)
      setEditing(null)
      return
    }

    const res = await fetch(editing ? `/api/films/${editing.id}` : "/api/films", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? "Could not save film")
    }
    setLogOpen(false)
    setEditing(null)
    await loadFilms()
  }

  async function deleteFilm(id: string) {
    if (preview) {
      setFilms((current) => {
        const next = current.filter((film) => film.id !== id)
        setKnownTags(tagsFrom(next))
        setStats(statsFrom(next))
        return next
      })
      setSelectedId(null)
      return
    }
    const res = await fetch(`/api/films/${id}`, { method: "DELETE" })
    if (!res.ok && res.status !== 204) throw new Error("Failed to delete film")
    setSelectedId(null)
    await loadFilms()
  }

  async function toggleLike(film: FilmLog) {
    if (preview) {
      setFilms((current) =>
        current.map((item) => (item.id === film.id ? { ...item, liked: !item.liked } : item))
      )
      return
    }
    const res = await fetch(`/api/films/${film.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liked: !film.liked }),
    })
    if (!res.ok) throw new Error("Failed to update film")
    await loadFilms()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-text">Films</h1>
          <p className="mt-1 text-sm text-muted">Log, rate, tag, and review what you watch</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setLogOpen(true)
          }}
          className="shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm text-bg-base transition-colors hover:bg-accent-hover"
        >
          Log a film
        </button>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          <span className="font-medium text-text">{stats.total}</span> films
        </span>
        <span>
          <span className="font-medium text-text">{stats.thisYear}</span> this year
        </span>
        <span>
          avg{" "}
          <span className="font-medium text-text">
            {stats.averageRating == null ? "—" : `${stats.averageRating.toFixed(1)}/10`}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-3 rounded-xl bg-bg-hover p-1">
        {(["films", "diary", "reviews"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-lg px-3 py-2 text-sm capitalize transition-colors ${
              tab === value ? "bg-bg-card text-text shadow-sm" : "text-muted hover:text-text"
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles"
              className="w-full rounded-lg border border-border bg-bg-card py-2 pl-9 pr-3 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as FilmSort)}
            className="rounded-lg border border-border bg-bg-card px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {knownTags.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <TagPill active={tag == null} onClick={() => setTag(null)}>
              All
            </TagPill>
            {knownTags.map((item) => (
              <TagPill key={item} active={tag === item} onClick={() => setTag(item)}>
                {item}
              </TagPill>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {[...Array(8)].map((_, index) => (
            <div key={index} className="aspect-[2/3] animate-pulse rounded-md bg-bg-card" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-negative/40 bg-negative/10 p-4 text-sm text-negative">
          {error}
        </div>
      )}

      {!loading && !error && films.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-border bg-bg-card py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20">
            <Clapperboard className="text-accent" size={28} />
          </div>
          <div>
            <p className="font-semibold text-text">Log your first film</p>
            <p className="mt-1 text-sm text-muted">Search a title to pull the poster, year, and artwork.</p>
          </div>
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover"
          >
            Log a film
          </button>
        </div>
      )}

      {!loading && !error && films.length > 0 && visible.length === 0 && (
        <p className="py-10 text-center text-sm text-muted">No films match these filters.</p>
      )}

      {!loading && !error && visible.length > 0 && tab === "films" && (
        <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-5 lg:grid-cols-6">
          {visible.map((film) => (
            <button
              key={film.id}
              type="button"
              onClick={() => setSelectedId(film.id)}
              className="text-left"
            >
              <FilmPoster title={film.title} year={film.releaseYear} posterUrl={film.posterUrl} />
              <div className="mt-1 flex min-h-4 items-center gap-1">
                <FilmRatingDisplay rating={film.rating} compact />
                {film.liked && <Heart size={10} className="text-rose-500" fill="currentColor" />}
                {film.review && <AlignLeft size={10} className="text-muted" />}
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && !error && visible.length > 0 && tab === "diary" && (
        <DiaryList films={visible} onSelect={setSelectedId} />
      )}

      {!loading && !error && visible.length > 0 && tab === "reviews" && (
        <div className="flex flex-col gap-3">
          {visible.map((film) => (
            <button
              key={film.id}
              type="button"
              onClick={() => setSelectedId(film.id)}
              className="flex gap-3 rounded-2xl border border-border bg-bg-card p-3 text-left hover:bg-bg-hover"
            >
              <FilmPoster
                title={film.title}
                year={film.releaseYear}
                posterUrl={film.posterUrl}
                className="w-14 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-text">
                      {film.title}{" "}
                      {film.releaseYear != null && (
                        <span className="font-normal text-muted">{film.releaseYear}</span>
                      )}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <FilmRatingDisplay rating={film.rating} />
                      {film.liked && <Heart size={12} className="text-rose-500" fill="currentColor" />}
                    </div>
                  </div>
                  <p className="shrink-0 text-xs text-muted">{formatShortDate(film.watchedDate)}</p>
                </div>
                {film.tags.length > 0 && (
                  <p className="mt-1 text-xs text-muted">{film.tags.join(" · ")}</p>
                )}
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-text">{film.review}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <FilmDetailSheet
          film={selected}
          onClose={() => setSelectedId(null)}
          onEdit={() => {
            setEditing(selected)
            setSelectedId(null)
            setLogOpen(true)
          }}
          onDelete={() => void deleteFilm(selected.id)}
          onToggleLike={() => void toggleLike(selected)}
        />
      )}

      {logOpen && (
        <LogFilmModal
          key={editing?.id ?? "new"}
          open={logOpen}
          initial={editing}
          knownTags={knownTags}
          previewSearch={preview ? previewSearch : undefined}
          onClose={() => {
            setLogOpen(false)
            setEditing(null)
          }}
          onSave={saveDraft}
        />
      )}
    </div>
  )
}

function TagPill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1 text-xs transition-colors ${
        active ? "bg-accent text-bg-base" : "bg-bg-card text-muted ring-1 ring-border hover:text-text"
      }`}
    >
      {children}
    </button>
  )
}

function DiaryList({
  films,
  onSelect,
}: {
  films: FilmLog[]
  onSelect: (id: string) => void
}) {
  const groups = groupByMonth(films)
  return (
    <div className="flex flex-col gap-6">
      {groups.map(([label, entries]) => (
        <section key={label}>
          <h2 className="mb-2 font-display text-lg font-medium tracking-tight text-text">{label}</h2>
          <div className="overflow-hidden rounded-2xl border border-border bg-bg-card">
            {entries.map((film) => (
              <button
                key={film.id}
                type="button"
                onClick={() => onSelect(film.id)}
                className="flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0 hover:bg-bg-hover"
              >
                <span className="w-7 shrink-0 text-center font-display text-lg text-text">
                  {Number(film.watchedDate.slice(8, 10))}
                </span>
                <FilmPoster
                  title={film.title}
                  year={film.releaseYear}
                  posterUrl={film.posterUrl}
                  className="w-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">
                    {film.title}{" "}
                    {film.releaseYear != null && (
                      <span className="text-muted">{film.releaseYear}</span>
                    )}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <FilmRatingDisplay rating={film.rating} />
                    {film.liked && <Heart size={11} className="text-rose-500" fill="currentColor" />}
                    {film.rewatch && <RotateCcw size={11} className="text-muted" />}
                    {film.review && <AlignLeft size={11} className="text-muted" />}
                    {film.tags.length > 0 && (
                      <span className="truncate text-[11px] text-muted">{film.tags.join(" · ")}</span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function groupByMonth(films: FilmLog[]): Array<[string, FilmLog[]]> {
  const groups = new Map<string, FilmLog[]>()
  for (const film of films) {
    const [year, month] = film.watchedDate.split("-").map(Number)
    const label = new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    })
    const list = groups.get(label) ?? []
    list.push(film)
    groups.set(label, list)
  }
  return [...groups.entries()]
}

function sortFilms(films: FilmLog[], sort: FilmSort): FilmLog[] {
  const copy = [...films]
  copy.sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
    if (sort === "highest" || sort === "lowest") {
      if (a.rating == null && b.rating == null) return b.watchedDate.localeCompare(a.watchedDate)
      if (a.rating == null) return 1
      if (b.rating == null) return -1
      if (a.rating !== b.rating) return sort === "highest" ? b.rating - a.rating : a.rating - b.rating
    }
    return b.watchedDate.localeCompare(a.watchedDate)
  })
  return copy
}

function tagsFrom(films: FilmLog[]): string[] {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const film of films) {
    for (const tag of film.tags) {
      const key = tag.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      tags.push(tag)
    }
  }
  return tags.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
}

function statsFrom(films: FilmLog[]): FilmStats {
  const year = String(new Date().getFullYear())
  const rated = films.filter((film) => film.rating != null)
  return {
    total: films.length,
    thisYear: films.filter((film) => film.watchedDate.startsWith(year)).length,
    averageRating:
      rated.length === 0
        ? null
        : Math.round((rated.reduce((sum, film) => sum + (film.rating ?? 0), 0) / rated.length) * 10) /
          10,
  }
}

function formatShortDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  })
}
