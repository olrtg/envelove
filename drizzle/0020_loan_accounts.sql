ALTER TABLE `accounts` ADD `interest_rate` integer;--> statement-breakpoint
ALTER TABLE `accounts` ADD `minimum_payment` integer;--> statement-breakpoint
ALTER TABLE `accounts` ADD `paired_category_id` text REFERENCES categories(id) ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_paired_category_id_unique` ON `accounts` (`paired_category_id`);