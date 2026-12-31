CREATE TABLE `trades` (
	`id` text PRIMARY KEY NOT NULL,
	`ticker` text NOT NULL,
	`title` text,
	`direction` text DEFAULT 'long' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`timeframe` text,
	`opened_at` text NOT NULL,
	`closed_at` text,
	`position_size_gbp` real,
	`entry_price` real,
	`stop_loss` real,
	`target_price` real,
	`exit_price` real,
	`currency` text DEFAULT 'USD' NOT NULL,
	`pnl_gbp` real,
	`pnl_pct` real,
	`pnl_overridden` integer DEFAULT false NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`thesis` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `trades_status_idx` ON `trades` (`status`);
--> statement-breakpoint
CREATE INDEX `trades_ticker_idx` ON `trades` (`ticker`);
--> statement-breakpoint
CREATE INDEX `trades_opened_at_idx` ON `trades` (`opened_at`);
--> statement-breakpoint
CREATE TABLE `trade_updates` (
	`id` text PRIMARY KEY NOT NULL,
	`trade_id` text NOT NULL,
	`type` text DEFAULT 'thought' NOT NULL,
	`occurred_at` text NOT NULL,
	`content` text NOT NULL,
	`price_snapshot` real,
	`pnl_gbp_snapshot` real,
	`pnl_pct_snapshot` real,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`trade_id`) REFERENCES `trades`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `trade_updates_trade_id_idx` ON `trade_updates` (`trade_id`);
--> statement-breakpoint
CREATE INDEX `trade_updates_occurred_at_idx` ON `trade_updates` (`occurred_at`);
--> statement-breakpoint
CREATE TABLE `trade_images` (
	`id` text PRIMARY KEY NOT NULL,
	`trade_id` text NOT NULL,
	`update_id` text,
	`display_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`storage_path` text NOT NULL,
	`uploaded_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`trade_id`) REFERENCES `trades`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`update_id`) REFERENCES `trade_updates`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trade_images_storage_path_unique` ON `trade_images` (`storage_path`);
--> statement-breakpoint
CREATE INDEX `trade_images_trade_id_idx` ON `trade_images` (`trade_id`);
--> statement-breakpoint
CREATE INDEX `trade_images_update_id_idx` ON `trade_images` (`update_id`);
