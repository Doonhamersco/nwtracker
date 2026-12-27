"use client"

import {
  formatTenPointRating,
  formatTenPointScore,
  isHalfStepRating,
} from "@/lib/films/rating"

export function FilmRatingDisplay({
  rating,
  className = "",
  compact = false,
}: {
  rating: number | null
  className?: string
  compact?: boolean
}) {
  if (rating == null) {
    return <span className={`text-[11px] tracking-tight text-muted ${className}`}>Unrated</span>
  }
  return (
    <span
      className={`font-medium tabular-nums leading-none tracking-tight text-amber-600 ${
        compact ? "text-[10px]" : "text-[11px]"
      } ${className}`}
      aria-label={`${formatTenPointScore(rating)} out of 10`}
    >
      {formatTenPointRating(rating)}
    </span>
  )
}

export function FilmRatingInput({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  const whole = value == null ? null : Math.floor(value)
  const halfActive = value != null && isHalfStepRating(value)
  const canAddHalf = value == null || value < 10

  function selectWhole(score: number) {
    onChange(score)
  }

  function toggleHalf() {
    if (value == null) {
      onChange(0.5)
      return
    }
    if (halfActive) {
      onChange(value - 0.5 < 0.5 ? null : value - 0.5)
      return
    }
    if (value < 10) onChange(value + 0.5)
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
          const selected = whole === score && value !== 0.5
          return (
            <button
              key={score}
              type="button"
              aria-label={`${score} out of 10`}
              aria-pressed={selected}
              onClick={() => selectWhole(score)}
              className={`h-10 rounded-lg text-sm font-medium tabular-nums transition-colors ${
                selected
                  ? "bg-amber-500 text-white shadow-sm"
                  : "bg-bg-hover text-text hover:bg-amber-50 hover:text-amber-700"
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
          aria-label={halfActive ? "Remove half point" : "Add half point"}
          aria-pressed={halfActive}
          disabled={!canAddHalf && !halfActive}
          onClick={toggleHalf}
          className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
            halfActive
              ? "border-amber-300 bg-amber-50 text-amber-700"
              : "border-border text-muted hover:bg-bg-hover hover:text-text"
          }`}
        >
          +0.5
        </button>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-xs text-muted hover:text-text"
        >
          Clear
        </button>
        <span className="ml-auto text-xs tabular-nums text-muted">
          {value == null ? "Unrated" : `${formatTenPointScore(value)} / 10`}
        </span>
      </div>
    </div>
  )
}
