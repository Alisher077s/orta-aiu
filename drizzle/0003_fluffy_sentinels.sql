CREATE TABLE `board` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`source_url` text DEFAULT '' NOT NULL,
	`starts` text,
	`location` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`pinned` integer DEFAULT 0 NOT NULL,
	`created_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "board_kind" CHECK("board"."kind" in ('announcement','event','hackathon','course','resource','update')),
	CONSTRAINT "board_status" CHECK("board"."status" in ('draft','published','archived'))
);
--> statement-breakpoint
CREATE INDEX `board_listing` ON `board` (`status`,`kind`,`starts`);--> statement-breakpoint
CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "comment_length" CHECK(length("comments"."body") BETWEEN 1 AND 1000)
);
--> statement-breakpoint
CREATE INDEX `comments_post` ON `comments` (`post_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `email_verifications` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `event_attendance` (
	`event_id` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `board`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_attendance` ON `event_attendance` (`event_id`,`user_id`);--> statement-breakpoint
CREATE TABLE `post_likes` (
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_post_like` ON `post_likes` (`post_id`,`user_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `email_verified_at` text;
--> statement-breakpoint
-- Official directories, not fabricated upcoming events. Checked 2026-10-23.
INSERT INTO board(id,kind,title,body,source_url,status,pinned) VALUES
('resource-aiu','resource','AIU · новости университета','Новости и объявления на официальном сайте университета. Актуальные условия уточняй у организатора.','https://aiu.kz/?lang=ru','published',1),
('resource-platonus','resource','Platonus AIU','Учебный портал AIU. Вход выполняется отдельно на сайте университета. ORTA не получает пароль и оценки Platonus.','https://aiu.c-platonus.kz/','published',1),
('resource-hub-events','resource','События Astana Hub','Официальная афиша: события, встречи и хакатоны. Выбирай Астану и проверяй дату и условия регистрации.','https://astanahub.com/en/event/?all=true','published',0),
('resource-hub-courses','course','Каталог курсов Astana Hub','Каталог Tech Orda. Сроки набора, стоимость и условия участия указаны на странице выбранного курса.','https://astanahub.com/en/techorda/course/?area=Astana','published',0);
