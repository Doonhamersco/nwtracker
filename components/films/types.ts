export interface FilmLog {
  id: string
  title: string
  releaseYear: number | null
  posterUrl: string | null
  watchedDate: string
  rating: number | null
  liked: boolean
  rewatch: boolean
  tags: string[]
  review: string | null
  createdAt: string
  updatedAt: string
}

export interface FilmStats {
  total: number
  thisYear: number
  averageRating: number | null
}

export interface FilmSearchHit {
  id: string
  title: string
  year: number | null
  posterUrl: string | null
  source: "tmdb" | "itunes" | "wikipedia"
}

export type FilmTab = "films" | "diary" | "reviews"
export type FilmSort = "newest" | "highest" | "lowest" | "title" | "liked"

export interface FilmDraft {
  title: string
  releaseYear: string
  posterUrl: string
  watchedDate: string
  rating: number | null
  liked: boolean
  rewatch: boolean
  tags: string[]
  review: string
}
