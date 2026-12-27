-- Scale film ratings from 5 stars (0.5–5.0) onto a 10-point scale (1.0–10.0).
-- 0.5 stars becomes 1.0/10, 4.5 stars becomes 9.0/10, and 5.0 stars becomes 10.0/10.
-- A marker row keeps this conversion idempotent if the SQL is applied again.
CREATE TABLE IF NOT EXISTS `__film_rating_scale` (
	`id` integer PRIMARY KEY NOT NULL CHECK (`id` = 1),
	`scale` integer NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `__film_rating_scale` (`id`, `scale`) VALUES (1, 5);
--> statement-breakpoint
UPDATE `film_logs`
SET `rating` = ROUND(`rating` * 2.0, 1)
WHERE `rating` IS NOT NULL
	AND (SELECT `scale` FROM `__film_rating_scale` WHERE `id` = 1) = 5;
--> statement-breakpoint
UPDATE `__film_rating_scale` SET `scale` = 10 WHERE `id` = 1;
