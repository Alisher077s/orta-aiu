CREATE TABLE `follows` (
	`follower_id` text NOT NULL,
	`following_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`following_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "no_self_follow" CHECK("follows"."follower_id" <> "follows"."following_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_follow` ON `follows` (`follower_id`,`following_id`);--> statement-breakpoint
CREATE INDEX `followers_lookup` ON `follows` (`following_id`);--> statement-breakpoint
CREATE TABLE `post_bookmarks` (
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_post_bookmark` ON `post_bookmarks` (`user_id`,`post_id`);--> statement-breakpoint
ALTER TABLE `board` ADD `search_text` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `offers` ADD `search_text` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `posts` ADD `search_text` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `search_text` text DEFAULT '' NOT NULL;