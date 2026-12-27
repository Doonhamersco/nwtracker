export const FILM_SORTS = [
  "newest",
  "highest",
  "lowest",
  "title",
  "liked",
] as const;

export type FilmSort = (typeof FILM_SORTS)[number];

export function isHalfStarRating(value: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (value < 0.5 || value > 5) return false;
  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;
}

export function formatStarRating(rating: number | null | undefined): string {
  if (rating == null) return "";
  const halves = Math.round(rating * 2);
  const full = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  return `${"★".repeat(full)}${half ? "½" : ""}`;
}
