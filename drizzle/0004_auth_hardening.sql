-- IMPORTANT: Before applying, resolve duplicate emails ignoring case; the unique index may reject duplicates.
-- Existing accounts remain active; new registrations explicitly use pending.
ALTER TABLE `users` ADD `accountStatus` enum('pending','active','disabled') NOT NULL DEFAULT 'active';
--> statement-breakpoint
ALTER TABLE `users` ADD `sessionVersion` int NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE (`email`);
