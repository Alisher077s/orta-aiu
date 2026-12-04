CREATE TABLE `conversation_members` (
	`conversation_id` text NOT NULL,
	`user_id` text NOT NULL,
	`last_read` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `conversation_member_once` ON `conversation_members` (`conversation_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`direct_key` text,
	`project_id` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "conversation_kind" CHECK(("conversations"."kind"='direct' AND "conversations"."direct_key" IS NOT NULL AND "conversations"."project_id" IS NULL) OR ("conversations"."kind"='project' AND "conversations"."project_id" IS NOT NULL AND "conversations"."direct_key" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `conversations_direct_key_unique` ON `conversations` (`direct_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `conversations_project_id_unique` ON `conversations` (`project_id`);--> statement-breakpoint
CREATE TABLE `help_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`skills` text DEFAULT '' NOT NULL,
	`mode` text NOT NULL,
	`budget` integer DEFAULT 0 NOT NULL,
	`exchange_text` text DEFAULT '' NOT NULL,
	`availability` text DEFAULT 'flexible' NOT NULL,
	`deadline` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`selected_user_id` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`selected_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "request_mode" CHECK("help_requests"."mode" in ('free','paid','exchange')),
	CONSTRAINT "request_status" CHECK("help_requests"."status" in ('open','matched','completed','cancelled')),
	CONSTRAINT "request_budget" CHECK(("help_requests"."mode"='paid' AND "help_requests"."budget" between 1 and 100000) OR ("help_requests"."mode"<>'paid' AND "help_requests"."budget"=0))
);
--> statement-breakpoint
CREATE INDEX `request_listing` ON `help_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `help_responses` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`request_id`) REFERENCES `help_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "response_status" CHECK("help_responses"."status" in ('pending','accepted','rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_help_response` ON `help_responses` (`request_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation_id` text NOT NULL,
	`sender_id` text NOT NULL,
	`body` text NOT NULL,
	`media` text DEFAULT '[]' NOT NULL,
	`client_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "message_body_limit" CHECK(length("messages"."body")<=4000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_retry_once` ON `messages` (`conversation_id`,`sender_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `message_conversation_order` ON `messages` (`conversation_id`,`id`);--> statement-breakpoint
CREATE TABLE `password_resets` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `password_resets_token_unique` ON `password_resets` (`token`);--> statement-breakpoint
CREATE TABLE `project_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`assignee_id` text,
	`due` text,
	`status` text DEFAULT 'todo' NOT NULL,
	`created_by` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "task_status" CHECK("project_tasks"."status" in ('todo','doing','done'))
);
--> statement-breakpoint
CREATE INDEX `tasks_by_project` ON `project_tasks` (`project_id`,`status`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`target_kind` text NOT NULL,
	`target_id` text NOT NULL,
	`reason` text NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`excerpt` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`resolution` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "report_target" CHECK("reports"."target_kind" in ('post','user','message','help')),
	CONSTRAINT "report_status" CHECK("reports"."status" in ('open','reviewed','dismissed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_report_per_target` ON `reports` (`reporter_id`,`target_kind`,`target_id`);--> statement-breakpoint
CREATE TABLE `trash` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_id` text NOT NULL,
	`kind` text DEFAULT 'post' NOT NULL,
	`title` text NOT NULL,
	`payload` text NOT NULL,
	`deleted_by` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "trash_kind" CHECK("trash"."kind"='post')
);
--> statement-breakpoint
CREATE TABLE `user_blocks` (
	`blocker_id` text NOT NULL,
	`blocked_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`blocker_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`blocked_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "no_self_block" CHECK("user_blocks"."blocker_id"<>"user_blocks"."blocked_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_user_block` ON `user_blocks` (`blocker_id`,`blocked_id`);--> statement-breakpoint
ALTER TABLE `event_attendance` ADD `show_profile` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `members` ADD `role_name` text DEFAULT 'Участник' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `availability` text DEFAULT 'flexible' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `interests` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `availability` text DEFAULT 'flexible' NOT NULL;