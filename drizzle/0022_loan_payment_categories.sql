PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`category_id` text,
	`payee_id` text,
	`transfer_id` text,
	`transfer_side` text,
	`date` text NOT NULL,
	`memo` text,
	`amount` integer NOT NULL,
	`reconciled` integer DEFAULT false NOT NULL,
	`reconciliation_adjustment` integer DEFAULT false NOT NULL,
	`starting_balance` integer DEFAULT false NOT NULL,
	`cleared` integer DEFAULT false NOT NULL,
	`interest_charge` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`payee_id`) REFERENCES `payees`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`transfer_id`) REFERENCES `transfers`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "transactions_reconciled_cleared_check" CHECK("__new_transactions"."reconciled" = 0 or "__new_transactions"."cleared" = 1),
	CONSTRAINT "transactions_amount_nonzero_check" CHECK("__new_transactions"."amount" <> 0),
	CONSTRAINT "transactions_transfer_linkage_check" CHECK(("__new_transactions"."transfer_id" is null and "__new_transactions"."transfer_side" is null) or ("__new_transactions"."transfer_id" is not null and "__new_transactions"."transfer_side" is not null)),
	CONSTRAINT "transactions_transfer_fields_check" CHECK("__new_transactions"."transfer_id" is null or "__new_transactions"."payee_id" is null),
	CONSTRAINT "transactions_transfer_side_amount_check" CHECK("__new_transactions"."transfer_side" is null or ("__new_transactions"."transfer_side" = 'outflow' and "__new_transactions"."amount" < 0) or ("__new_transactions"."transfer_side" = 'inflow' and "__new_transactions"."amount" > 0))
);
--> statement-breakpoint
INSERT INTO `__new_transactions`("id", "account_id", "category_id", "payee_id", "transfer_id", "transfer_side", "date", "memo", "amount", "reconciled", "reconciliation_adjustment", "starting_balance", "cleared", "interest_charge", "created_at", "updated_at") SELECT "id", "account_id", "category_id", "payee_id", "transfer_id", "transfer_side", "date", "memo", "amount", "reconciled", "reconciliation_adjustment", "starting_balance", "cleared", "interest_charge", "created_at", "updated_at" FROM `transactions`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
ALTER TABLE `__new_transactions` RENAME TO `transactions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `transactions_account_id_date_created_at_idx` ON `transactions` (`account_id`,`date`,`created_at`);--> statement-breakpoint
CREATE INDEX `transactions_category_id_idx` ON `transactions` (`category_id`);--> statement-breakpoint
CREATE INDEX `transactions_payee_id_idx` ON `transactions` (`payee_id`);--> statement-breakpoint
CREATE INDEX `transactions_transfer_id_idx` ON `transactions` (`transfer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_transfer_id_side_unique` ON `transactions` (`transfer_id`,`transfer_side`);--> statement-breakpoint
UPDATE `transactions` SET `category_id` = (
	SELECT `loan`.`paired_category_id` FROM `transactions` AS `other`
	INNER JOIN `accounts` AS `loan` ON `loan`.`id` = `other`.`account_id`
	WHERE `other`.`transfer_id` = `transactions`.`transfer_id` AND `other`.`id` <> `transactions`.`id`
		AND `loan`.`type` IN ('mortgage', 'auto_loan', 'student_loan', 'personal_loan', 'medical_debt', 'other_debt')
)
WHERE `transfer_id` IS NOT NULL AND `category_id` IS NULL
	AND (SELECT `type` FROM `accounts` WHERE `accounts`.`id` = `transactions`.`account_id`) IN ('checking', 'savings', 'cash', 'credit_card', 'line_of_credit');
