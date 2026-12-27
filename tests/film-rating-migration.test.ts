import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const migrationsDir = path.join(process.cwd(), "db", "migrations");

function applySqlFile(sqlite: Database.Database, filename: string) {
  const sql = fs.readFileSync(path.join(migrationsDir, filename), "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) {
    const trimmed = statement.trim();
    if (trimmed) sqlite.exec(trimmed);
  }
}

function databaseBeforeRatingMigration() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (file.startsWith("0016_")) break;
    applySqlFile(sqlite, file);
  }
  return sqlite;
}

function insertFilm(
  sqlite: Database.Database,
  id: string,
  title: string,
  rating: number | null
) {
  sqlite
    .prepare(
      "INSERT INTO film_logs (id, title, watched_date, rating) VALUES (?, ?, '2026-12-20', ?)"
    )
    .run(id, title, rating);
}

describe("film rating out-of-10 migration", () => {
  it("doubles existing 5-star scores and leaves unrated films alone", () => {
    const sqlite = databaseBeforeRatingMigration();
    insertFilm(sqlite, "half", "Half star", 0.5);
    insertFilm(sqlite, "mid", "Mid", 4.5);
    insertFilm(sqlite, "perfect", "Perfect", 5);
    insertFilm(sqlite, "plain", "Unrated", null);

    applySqlFile(sqlite, "0016_film_rating_out_of_10.sql");

    const rows = sqlite
      .prepare("SELECT id, rating FROM film_logs ORDER BY id")
      .all() as Array<{ id: string; rating: number | null }>;
    expect(rows).toEqual([
      { id: "half", rating: 1 },
      { id: "mid", rating: 9 },
      { id: "perfect", rating: 10 },
      { id: "plain", rating: null },
    ]);
  });

  it("does not scale ratings a second time if the migration SQL is reapplied", () => {
    const sqlite = databaseBeforeRatingMigration();
    insertFilm(sqlite, "mid", "Mid", 4.5);
    insertFilm(sqlite, "low", "Low", 2);

    applySqlFile(sqlite, "0016_film_rating_out_of_10.sql");
    applySqlFile(sqlite, "0016_film_rating_out_of_10.sql");

    const rows = sqlite
      .prepare("SELECT id, rating FROM film_logs ORDER BY id")
      .all() as Array<{ id: string; rating: number | null }>;
    expect(rows).toEqual([
      { id: "low", rating: 4 },
      { id: "mid", rating: 9 },
    ]);
  });
});
