"use client"

import { formatStarRating } from "@/lib/films/rating"

export function StarRatingDisplay({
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
      className={`text-[11px] leading-none tracking-tight text-amber-500 ${className}`}
      aria-label={`${rating} stars`}
    >
      {formatStarRating(rating)}
    </span>
  )
}

export function StarRatingInput({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((star) => {
          const full = value != null && value >= star
          const half = value != null && value >= star - 0.5 && value < star
          return (
            <span key={star} className="relative inline-flex h-8 w-7">
              <button
                type="button"
                aria-label={`${star - 0.5} stars`}
                className="absolute inset-y-0 left-0 w-1/2"
                onClick={() => onChange(star - 0.5)}
              />
              <button
                type="button"
                aria-label={`${star} stars`}
                className="absolute inset-y-0 right-0 w-1/2"
                onClick={() => onChange(star)}
              />
              <span className="pointer-events-none text-2xl leading-8 text-border-strong">★</span>
              <span
                className="pointer-events-none absolute inset-0 overflow-hidden text-2xl leading-8 text-amber-500"
                style={{ width: full ? "100%" : half ? "50%" : "0%" }}
              >
                ★
              </span>
            </span>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => onChange(null)}
        className="text-xs text-muted hover:text-text"
      >
        Clear
      </button>
      <span className="text-xs text-muted">{value == null ? "Unrated" : value.toFixed(1)}</span>
    </div>
  )
}
