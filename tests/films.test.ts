import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetAllTables } from "./helpers/test-db";
import { filmLogs } from "@/db/schema";
import { createFilmSchema, updateFilmSchema } from "@/lib/validators/films";

vi.mock("@/db/client", async () => {
  const { createTestDb } = await import("./helpers/test-db");
  const { db, sqlite } = createTestDb();
  return { db, _sqlite: sqlite };
});

const {
  createFilmLog,
  deleteFilmLog,
  filmStats,
  listFilmLogs,
  listFilmTags,
  updateFilmLog,
} = await import("@/lib/services/films");
const { POST, GET } = await import("@/app/api/films/route");
const { PATCH, DELETE } = await import("@/app/api/films/[id]/route");

const clientModule = await import("@/db/client");
const { db } = clientModule;
const sqlite = (clientModule as unknown as { _sqlite: import("better-sqlite3").Database })._sqlite;

beforeEach(() => {
  resetAllTables(sqlite);
});

function log(overrides: Partial<Parameters<typeof createFilmLog>[0]> = {}) {
  return createFilmLog({
    title: "Inception",
    releaseYear: 2010,
    posterUrl: "https://example.com/inception.jpg",
    watchedDate: "2026-12-20",
    rating: 9,
    liked: true,
    rewatch: false,
    tags: ["cinema 26", "imax"],
    review: "A dream within a dream.",
    ...overrides,
  });
}

describe("film logs", () => {
  it("creates, updates, lists, and removes a film", () => {
    const created = log();
    expect(created.title).toBe("Inception");
    expect(created.rating).toBe(9);
    expect(created.tags).toEqual(["cinema 26", "imax"]);
    expect(created.liked).toBe(true);

    const updated = updateFilmLog(created.id, { rating: 10, review: null, rewatch: true });
    expect(updated.rating).toBe(10);
    expect(updated.review).toBeNull();
    expect(updated.rewatch).toBe(true);
    expect(listFilmLogs()).toHaveLength(1);

    deleteFilmLog(created.id);
    expect(listFilmLogs()).toEqual([]);
    expect(db.select().from(filmLogs).all()).toHaveLength(0);
  });

  it("stores half-point scores and allows clearing a rating", () => {
    const created = log({ rating: 8.5 });
    expect(created.rating).toBe(8.5);

    const half = updateFilmLog(created.id, { rating: 7.5 });
    expect(half.rating).toBe(7.5);

    const cleared = updateFilmLog(created.id, { rating: null });
    expect(cleared.rating).toBeNull();
  });

  it("filters by tag and title search", () => {
    log();
    log({
      title: "Dune: Part Two",
      releaseYear: 2024,
      watchedDate: "2026-11-02",
      rating: 10,
      liked: false,
      tags: ["imax"],
      review: null,
    });
    log({
      title: "The Drama",
      releaseYear: 2026,
      watchedDate: "2026-12-01",
      rating: 7,
      tags: ["cinema 26"],
      review: "Sharp and uncomfortable.",
    });

    expect(listFilmLogs({ tag: "IMAX" }).map((film) => film.title)).toEqual([
      "Inception",
      "Dune: Part Two",
    ]);
    expect(listFilmLogs({ q: "dune" }).map((film) => film.title)).toEqual(["Dune: Part Two"]);
    expect(listFilmTags()).toEqual(["cinema 26", "imax"]);
  });

  it("sorts by watched date, rating, title, and liked", () => {
    log({ title: "Zulu", watchedDate: "2026-01-01", rating: 4, liked: false, tags: [] });
    log({ title: "Alien", watchedDate: "2026-06-01", rating: 10, liked: true, tags: [] });
    log({ title: "Moon", watchedDate: "2026-03-01", rating: null, liked: false, tags: [] });
    log({ title: "Heat", watchedDate: "2026-04-01", rating: 8.5, liked: false, tags: [] });

    expect(listFilmLogs({ sort: "newest" }).map((film) => film.title)).toEqual([
      "Alien",
      "Heat",
      "Moon",
      "Zulu",
    ]);
    expect(listFilmLogs({ sort: "highest" }).map((film) => film.title)).toEqual([
      "Alien",
      "Heat",
      "Zulu",
      "Moon",
    ]);
    expect(listFilmLogs({ sort: "lowest" }).map((film) => film.title)).toEqual([
      "Zulu",
      "Heat",
      "Alien",
      "Moon",
    ]);
    expect(listFilmLogs({ sort: "title" }).map((film) => film.title)).toEqual([
      "Alien",
      "Heat",
      "Moon",
      "Zulu",
    ]);
    expect(listFilmLogs({ sort: "liked" }).map((film) => film.title)).toEqual(["Alien"]);
  });

  it("computes totals, this-year count, and average rating out of 10", () => {
    log({ watchedDate: "2026-12-20", rating: 8 });
    log({ title: "Heat", watchedDate: "2025-05-01", rating: 10, tags: [] });
    log({ title: "Unrated", watchedDate: "2026-02-02", rating: null, tags: [] });

    expect(filmStats(new Date("2026-12-27T12:00:00Z"))).toEqual({
      total: 3,
      thisYear: 2,
      averageRating: 9,
    });
  });

  it("rejects a missing film", () => {
    expect(() => updateFilmLog("missing", { title: "Nope" })).toThrow(/not found/);
    expect(() => deleteFilmLog("missing")).toThrow(/not found/);
  });
});

describe("film rating validation", () => {
  it("accepts half-point scores from 0.5 to 10 and null", () => {
    for (const rating of [0.5, 1, 7.5, 8.5, 10, null]) {
      expect(
        createFilmSchema.safeParse({
          title: "Inception",
          watchedDate: "2026-12-20",
          rating,
        }).success
      ).toBe(true);
    }
  });

  it("rejects scores outside the 10-point half-step scale", () => {
    for (const rating of [0, 0.25, 4.2, 10.5, 11, -1]) {
      const parsed = createFilmSchema.safeParse({
        title: "Inception",
        watchedDate: "2026-12-20",
        rating,
      });
      expect(parsed.success).toBe(false);
    }

    expect(updateFilmSchema.safeParse({ rating: 5.25 }).success).toBe(false);
  });
});

describe("film routes", () => {
  it("validates and round-trips through the API", async () => {
    const bad = await POST(
      new NextRequest("http://localhost/api/films", {
        method: "POST",
        body: JSON.stringify({ title: "", watchedDate: "2026-12-27", rating: 4.2 }),
      })
    );
    expect(bad.status).toBe(422);

    const tooHigh = await POST(
      new NextRequest("http://localhost/api/films", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Inception", watchedDate: "2026-12-20", rating: 10.5 }),
      })
    );
    expect(tooHigh.status).toBe(422);

    const created = await POST(
      new NextRequest("http://localhost/api/films", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Inception",
          releaseYear: 2010,
          watchedDate: "2026-12-20",
          rating: 8.5,
          liked: true,
          tags: ["cinema 26"],
          review: "Still holds up.",
        }),
      })
    );
    expect(created.status).toBe(201);
    const film = (await created.json()) as { id: string; rating: number };

    const listed = await GET(new NextRequest("http://localhost/api/films?tag=cinema%2026&sort=highest"));
    expect(listed.status).toBe(200);
    const body = (await listed.json()) as {
      films: Array<{ title: string; rating: number }>;
      tags: string[];
      stats: { total: number; averageRating: number | null };
    };
    expect(body.films).toHaveLength(1);
    expect(body.films[0]?.title).toBe("Inception");
    expect(body.films[0]?.rating).toBe(8.5);
    expect(body.tags).toEqual(["cinema 26"]);
    expect(body.stats.total).toBe(1);
    expect(body.stats.averageRating).toBe(8.5);

    const patched = await PATCH(
      new NextRequest("http://localhost/api/films/" + film.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: 10 }),
      }),
      { params: Promise.resolve({ id: film.id }) }
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { rating: number }).rating).toBe(10);

    const cleared = await PATCH(
      new NextRequest("http://localhost/api/films/" + film.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: null }),
      }),
      { params: Promise.resolve({ id: film.id }) }
    );
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as { rating: number | null }).rating).toBeNull();

    const removed = await DELETE(new NextRequest("http://localhost/api/films/" + film.id), {
      params: Promise.resolve({ id: film.id }),
    });
    expect(removed.status).toBe(204);
    expect(listFilmLogs()).toEqual([]);
  });
});
