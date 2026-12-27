CREATE TABLE `film_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`release_year` integer,
	`poster_url` text,
	`watched_date` text NOT NULL,
	`rating` real,
	`liked` integer DEFAULT false NOT NULL,
	`rewatch` integer DEFAULT false NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`review` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `film_logs_watched_date_idx` ON `film_logs` (`watched_date`);
