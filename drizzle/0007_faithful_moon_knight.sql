CREATE TABLE `circle_items` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`author_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`starts` text,
	`location` text DEFAULT '' NOT NULL,
	`accepted_reply` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "circle_item_kind" CHECK("circle_items"."kind" in ('post','question','material','event'))
);
--> statement-breakpoint
CREATE INDEX `circle_item_date` ON `circle_items` (`circle_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `circle_members` (
	`circle_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "circle_member_status" CHECK("circle_members"."status" in ('pending','active','rejected')),
	CONSTRAINT "circle_member_role" CHECK("circle_members"."role" in ('owner','moderator','member'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_circle_member` ON `circle_members` (`circle_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `circle_replies` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `circle_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `circles` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`topic` text DEFAULT '' NOT NULL,
	`join_policy` text DEFAULT 'approval' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "circle_kind" CHECK("circles"."kind" in ('club','room')),
	CONSTRAINT "circle_join" CHECK("circles"."join_policy" in ('open','approval')),
	CONSTRAINT "circle_status" CHECK("circles"."status" in ('active','archived'))
);
--> statement-breakpoint
CREATE TABLE `event_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`checked_at` text,
	`checked_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `board`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`checked_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ticket_status" CHECK("event_tickets"."status" in ('active','cancelled','checked_in'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_event_ticket` ON `event_tickets` (`event_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `external_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `portfolios` (
	`user_id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`published` integer DEFAULT 0 NOT NULL,
	`sections` text DEFAULT '[]' NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `portfolios_slug_unique` ON `portfolios` (`slug`);--> statement-breakpoint
CREATE TABLE `time_swaps` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`partner_id` text NOT NULL,
	`offer` text NOT NULL,
	`request` text NOT NULL,
	`minutes` integer NOT NULL,
	`status` text DEFAULT 'proposed' NOT NULL,
	`owner_done` integer DEFAULT 0 NOT NULL,
	`partner_done` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`partner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "swap_minutes" CHECK("time_swaps"."minutes" between 15 and 480),
	CONSTRAINT "swap_status" CHECK("time_swaps"."status" in ('proposed','accepted','completed','cancelled')),
	CONSTRAINT "swap_people" CHECK("time_swaps"."owner_id"<>"time_swaps"."partner_id")
);
--> statement-breakpoint
ALTER TABLE `board` ADD `cover_url` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `title_kk` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `body_kk` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `date_only` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `external_event` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `tickets_enabled` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `capacity` integer;--> statement-breakpoint
ALTER TABLE posts ADD format text NOT NULL DEFAULT 'post' CHECK(format IN ('post','reel'));
