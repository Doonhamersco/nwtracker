export const FILM_SORTS = [
  "newest",
  "highest",
  "lowest",
  "title",
  "liked",
] as const;

export type FilmSort = (typeof FILM_SORTS)[number];

export const FILM_RATING_MIN = 1;
export const FILM_RATING_MAX = 10;

export function isTenPointRating(value: number): boolean {
  return Number.isInteger(value) && value >= FILM_RATING_MIN && value <= FILM_RATING_MAX;
}

export function formatTenPointRating(rating: number | null | undefined): string {
  if (rating == null) return "";
  return `${rating}/10`;
}

/** Convert a stored 5-star (half-star) rating onto the 10-point scale. */
export function starRatingToTenPoint(rating: number): number {
  return Math.round(rating * 2);
}
