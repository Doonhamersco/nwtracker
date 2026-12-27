"use client"

import { FILM_RATING_MAX, FILM_RATING_MIN, formatTenPointRating } from "@/lib/films/rating"

const SCORES = Array.from(
  { length: FILM_RATING_MAX - FILM_RATING_MIN + 1 },
  (_, index) => FILM_RATING_MIN + index
)

export function RatingDisplay({
  rating,
  className = "",
}: {
  rating: number | null
  className?: string
}) {
  if (rating == null) {
    return <span className={`text-[11px] tracking-tight text-muted ${className}`}>Unrated</span>
  }
  return (
    <span
      className={`text-[11px] leading-none tracking-tight text-amber-600 ${className}`}
      aria-label={`${rating} out of 10`}
    >
      {formatTenPointRating(rating)}
    </span>
  )
}

export function RatingInput({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Rating out of 10">
        {SCORES.map((score) => {
          const selected = value === score
          return (
            <button
              key={score}
              type="button"
              aria-label={`${score} out of 10`}
              aria-pressed={selected}
              onClick={() => onChange(score)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm tabular-nums transition-colors ${
                selected
                  ? "bg-amber-500 text-white"
                  : value != null && score < value
                    ? "bg-amber-100 text-amber-800"
                    : "border border-border text-muted hover:bg-bg-hover hover:text-text"
              }`}
            >
              {score}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-xs text-muted hover:text-text"
        >
          Clear
        </button>
        <span className="text-xs text-muted">
          {value == null ? "Unrated" : formatTenPointRating(value)}
        </span>
      </div>
    </div>
  )
}
