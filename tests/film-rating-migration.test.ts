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

describe("0016 film rating out of 10", () => {
  it("doubles stored half-star ratings onto the 10-point scale", () => {
    const sqlite = new Database(":memory:");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const file of files) {
      if (file.startsWith("0016_")) break;
      applySqlFile(sqlite, file);
    }

    sqlite
      .prepare(
        "INSERT INTO film_logs (id, title, watched_date, rating) VALUES (?, ?, ?, ?)"
      )
      .run("a", "Half", "2026-12-01", 4.5);
    sqlite
      .prepare(
        "INSERT INTO film_logs (id, title, watched_date, rating) VALUES (?, ?, ?, ?)"
      )
      .run("b", "Top", "2026-12-02", 5);
    sqlite
      .prepare(
        "INSERT INTO film_logs (id, title, watched_date, rating) VALUES (?, ?, ?, ?)"
      )
      .run("c", "Unrated", "2026-12-03", null);

    applySqlFile(sqlite, "0016_film_rating_out_of_10.sql");

    const rows = sqlite
      .prepare("SELECT id, rating FROM film_logs ORDER BY id")
      .all() as Array<{ id: string; rating: number | null }>;
    expect(rows).toEqual([
      { id: "a", rating: 9 },
      { id: "b", rating: 10 },
      { id: "c", rating: null },
    ]);
  });
});
