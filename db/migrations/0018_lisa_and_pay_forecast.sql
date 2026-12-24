ALTER TABLE `career_plans` ADD `pay_award_rate` real DEFAULT 0.035 NOT NULL;--> statement-breakpoint
ALTER TABLE `career_plans` ADD `increment_start_date` text DEFAULT '2026-09-01' NOT NULL;--> statement-breakpoint
ALTER TABLE `career_plans` ADD `student_loan_enabled` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `career_plans` ADD `monthly_post_tax_deduction` real DEFAULT 50 NOT NULL;--> statement-breakpoint
UPDATE `career_plans`
SET `police_contribution_rate` = 0.137
WHERE `police_contribution_rate` = 0.1344;--> statement-breakpoint
UPDATE `career_plans`
SET `scottish_higher_rate_threshold` = 43662
WHERE `scottish_higher_rate_threshold` = 43663;--> statement-breakpoint
UPDATE `career_plans`
SET `pay_scale_json` = '[34001,36995,39988,42377,43683,45064,46321,47440,48940,51842,52873,54597]'
WHERE `pay_scale_json` = '[34000,36333,38667,41000,43333,45667,48000,50333,52667,55000]';--> statement-breakpoint
CREATE TABLE `lisa_account_settings` (
	`account_id` text PRIMARY KEY NOT NULL,
	`opened_on` text,
	`hold_until` text,
	`hold_note` text,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE TABLE `lisa_contributions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`amount_gbp` real NOT NULL,
	`bonus_received` integer DEFAULT 0 NOT NULL,
	`bonus_gbp` real NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE INDEX `lisa_contributions_account_date_idx` ON `lisa_contributions` (`account_id`,`date`);
