"use client"

import { useState } from "react"

export function FilmPoster({
  title,
  year,
  posterUrl,
  className = "",
}: {
  title: string
  year: number | null
  posterUrl: string | null
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const showImage = Boolean(posterUrl) && !failed

  return (
    <div
      className={`relative overflow-hidden rounded-md bg-bg-hover shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${className}`}
      style={{ aspectRatio: "2 / 3" }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={posterUrl ?? ""}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-end bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 p-2 text-white">
          <p className="font-display text-[11px] font-medium leading-tight sm:text-sm">{title}</p>
          {year != null && <p className="mt-1 text-[10px] text-white/70">{year}</p>}
        </div>
      )}
    </div>
  )
}
