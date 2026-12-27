"use client"

import { useEffect } from "react"
import { Heart, Pencil, RotateCcw, Trash2, X } from "lucide-react"
import { FilmPoster } from "./FilmPoster"
import { FilmRatingDisplay } from "./FilmRating"
import type { FilmLog } from "./types"

export function FilmDetailSheet({
  film,
  onClose,
  onEdit,
  onDelete,
  onToggleLike,
}: {
  film: FilmLog
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
  onToggleLike: () => void
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-bg-card shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="truncate font-display text-lg font-medium text-text">{film.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg-hover hover:text-text"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-[120px_1fr] gap-4">
            <FilmPoster title={film.title} year={film.releaseYear} posterUrl={film.posterUrl} />
            <div className="min-w-0">
              <p className="text-sm text-muted">{film.releaseYear ?? "Year unknown"}</p>
              <div className="mt-2">
                <FilmRatingDisplay rating={film.rating} className="text-base" />
              </div>
              <p className="mt-3 text-sm text-text">Watched {formatWatched(film.watchedDate)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onToggleLike}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
                    film.liked
                      ? "border-rose-200 bg-rose-50 text-rose-600"
                      : "border-border text-muted"
                  }`}
                >
                  <Heart size={14} fill={film.liked ? "currentColor" : "none"} />
                  {film.liked ? "Liked" : "Like"}
                </button>
                {film.rewatch && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-muted">
                    <RotateCcw size={14} />
                    Rewatch
                  </span>
                )}
              </div>
            </div>
          </div>

          {film.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {film.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-bg-hover px-2.5 py-1 text-xs text-muted">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {film.review && (
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-text">{film.review}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm text-negative hover:bg-negative/10"
          >
            <Trash2 size={14} />
            Delete
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm text-bg-base hover:bg-accent-hover"
          >
            <Pencil size={14} />
            Edit
          </button>
        </div>
      </div>
    </div>
  )
}

function formatWatched(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}
