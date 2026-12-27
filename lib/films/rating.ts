export const FILM_SORTS = [
  "newest",
  "highest",
  "lowest",
  "title",
  "liked",
] as const;

export type FilmSort = (typeof FILM_SORTS)[number];

export const FILM_RATING_MIN = 0.5;
export const FILM_RATING_MAX = 10;

export function isTenPointRating(value: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (value < FILM_RATING_MIN || value > FILM_RATING_MAX) return false;
  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;
}

export function formatTenPointScore(rating: number): string {
  const rounded = Math.round(rating * 2) / 2;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatTenPointRating(rating: number | null | undefined): string {
  if (rating == null) return "";
  return `${formatTenPointScore(rating)}/10`;
}

export function isHalfStepRating(value: number): boolean {
  return Math.round(value * 2) % 2 === 1;
}
