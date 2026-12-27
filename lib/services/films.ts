import { randomUUID } from "crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { filmLogs } from "@/db/schema";
import { FILM_SORTS, type FilmSort } from "@/lib/films/rating";
import { filmHasTag, parseTags, serializeTags, uniqueTags } from "@/lib/films/tags";
import type { CreateFilmInput, UpdateFilmInput } from "@/lib/validators/films";

export type FilmLogRow = typeof filmLogs.$inferSelect;

export interface FilmLog {
  id: string;
  title: string;
  releaseYear: number | null;
  posterUrl: string | null;
  watchedDate: string;
  rating: number | null;
  liked: boolean;
  rewatch: boolean;
  tags: string[];
  review: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FilmListQuery {
  tag?: string | null;
  q?: string | null;
  sort?: string | null;
  liked?: boolean;
  reviewed?: boolean;
}

export interface FilmStats {
  total: number;
  thisYear: number;
  averageRating: number | null;
}

export function toFilmLog(row: FilmLogRow): FilmLog {
  return {
    id: row.id,
    title: row.title,
    releaseYear: row.releaseYear ?? null,
    posterUrl: blankToNull(row.posterUrl),
    watchedDate: row.watchedDate,
    rating: row.rating ?? null,
    liked: Boolean(row.liked),
    rewatch: Boolean(row.rewatch),
    tags: parseTags(row.tags),
    review: blankToNull(row.review),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listFilmLogs(query: FilmListQuery = {}): FilmLog[] {
  const rows = db
    .select()
    .from(filmLogs)
    .orderBy(desc(filmLogs.watchedDate), desc(filmLogs.createdAt))
    .all()
    .map(toFilmLog);

  const tag = query.tag?.trim() ?? "";
  const q = query.q?.trim().toLowerCase() ?? "";
  const sort = parseSort(query.sort);

  const filtered = rows.filter((film) => {
    if (tag && !filmHasTag(film.tags, tag)) return false;
    if (q && !film.title.toLowerCase().includes(q)) return false;
    if (query.liked && !film.liked) return false;
    if (query.reviewed && !film.review) return false;
    if (sort === "liked" && !film.liked) return false;
    return true;
  });

  return sortFilms(filtered, sort);
}

export function listFilmTags(): string[] {
  const tags: string[] = [];
  for (const film of listFilmLogs()) {
    tags.push(...film.tags);
  }
  return uniqueTags(tags).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

export function filmStats(now = new Date()): FilmStats {
  const films = listFilmLogs();
  const year = String(now.getFullYear());
  const rated = films.filter((film) => film.rating != null);
  const averageRating =
    rated.length === 0
      ? null
      : Math.round((rated.reduce((sum, film) => sum + (film.rating ?? 0), 0) / rated.length) * 10) /
        10;

  return {
    total: films.length,
    thisYear: films.filter((film) => film.watchedDate.startsWith(year)).length,
    averageRating,
  };
}

export function getFilmLog(id: string): FilmLog | null {
  const [row] = db.select().from(filmLogs).where(eq(filmLogs.id, id)).all();
  return row ? toFilmLog(row) : null;
}

export function createFilmLog(input: CreateFilmInput): FilmLog {
  const id = randomUUID();
  db.insert(filmLogs)
    .values({
      id,
      title: input.title.trim(),
      releaseYear: input.releaseYear ?? null,
      posterUrl: blankToNull(input.posterUrl),
      watchedDate: input.watchedDate,
      rating: input.rating ?? null,
      liked: input.liked ?? false,
      rewatch: input.rewatch ?? false,
      tags: serializeTags(input.tags),
      review: blankToNull(input.review),
    })
    .run();
  return requireFilm(id);
}

export function updateFilmLog(id: string, input: UpdateFilmInput): FilmLog {
  requireFilm(id);
  const patch: Partial<typeof filmLogs.$inferInsert> = {
    updatedAt: new Date().toISOString(),
  };
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.releaseYear !== undefined) patch.releaseYear = input.releaseYear;
  if (input.posterUrl !== undefined) patch.posterUrl = blankToNull(input.posterUrl);
  if (input.watchedDate !== undefined) patch.watchedDate = input.watchedDate;
  if (input.rating !== undefined) patch.rating = input.rating;
  if (input.liked !== undefined) patch.liked = input.liked;
  if (input.rewatch !== undefined) patch.rewatch = input.rewatch;
  if (input.tags !== undefined) patch.tags = serializeTags(input.tags);
  if (input.review !== undefined) patch.review = blankToNull(input.review);

  db.update(filmLogs).set(patch).where(eq(filmLogs.id, id)).run();
  return requireFilm(id);
}

export function deleteFilmLog(id: string): void {
  requireFilm(id);
  db.delete(filmLogs).where(eq(filmLogs.id, id)).run();
}

function requireFilm(id: string): FilmLog {
  const film = getFilmLog(id);
  if (!film) throw new Error(`Film not found: ${id}`);
  return film;
}

function parseSort(value: string | null | undefined): FilmSort {
  if (value && (FILM_SORTS as readonly string[]).includes(value)) {
    return value as FilmSort;
  }
  return "newest";
}

function sortFilms(films: FilmLog[], sort: FilmSort): FilmLog[] {
  const copy = [...films];
  copy.sort((a, b) => {
    if (sort === "title") {
      const byTitle = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      if (byTitle !== 0) return byTitle;
      return b.watchedDate.localeCompare(a.watchedDate);
    }
    if (sort === "highest" || sort === "lowest") {
      const aRating = a.rating;
      const bRating = b.rating;
      if (aRating == null && bRating == null) return compareWatched(b, a);
      if (aRating == null) return 1;
      if (bRating == null) return -1;
      if (aRating !== bRating) {
        return sort === "highest" ? bRating - aRating : aRating - bRating;
      }
      return compareWatched(b, a);
    }
    return compareWatched(b, a);
  });
  return copy;
}

function compareWatched(a: FilmLog, b: FilmLog): number {
  const byDate = a.watchedDate.localeCompare(b.watchedDate);
  if (byDate !== 0) return byDate;
  return a.createdAt.localeCompare(b.createdAt);
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
