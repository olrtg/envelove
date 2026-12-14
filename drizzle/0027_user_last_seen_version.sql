ALTER TABLE `user` ADD `last_seen_version` text;--> statement-breakpoint
-- Accounts that exist now were made before release notes; 0.1.0 is the release they last ran.
UPDATE `user` SET `last_seen_version` = '0.1.0';