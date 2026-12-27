import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const filmLogs = sqliteTable("film_logs", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  releaseYear: integer("release_year"),
  posterUrl: text("poster_url"),
  watchedDate: text("watched_date").notNull(), // ISO date YYYY-MM-DD
  rating: real("rating"), // 0.5–10.0 in half-point steps, or null if unrated
  liked: integer("liked", { mode: "boolean" }).notNull().default(false),
  rewatch: integer("rewatch", { mode: "boolean" }).notNull().default(false),
  tags: text("tags").notNull().default("[]"), // JSON string array
  review: text("review"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
