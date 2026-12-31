ALTER TABLE `trades` ADD `is_hypothetical` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `trades` ADD `hypothetical_outcome` text;--> statement-breakpoint
CREATE INDEX `trades_is_hypothetical_idx` ON `trades` (`is_hypothetical`);
