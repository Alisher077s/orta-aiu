CREATE INDEX `experience_user_date` ON `experience` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `meetings_host_status_starts` ON `meetings` (`host_id`,`status`,`starts`);--> statement-breakpoint
CREATE INDEX `meetings_guest_status_starts` ON `meetings` (`guest_id`,`status`,`starts`);--> statement-breakpoint
CREATE INDEX `members_user_project` ON `members` (`user_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `notifications_user_read` ON `notifications` (`user_id`,`read`);--> statement-breakpoint
CREATE INDEX `payments_created_status` ON `payments` (`created_at`,`status`);--> statement-breakpoint
CREATE INDEX `posts_created` ON `posts` (`created_at`);--> statement-breakpoint
CREATE INDEX `tasks_assignee_status_due` ON `project_tasks` (`assignee_id`,`status`,`due`);--> statement-breakpoint
CREATE INDEX `projects_status` ON `projects` (`status`);--> statement-breakpoint
CREATE INDEX `reports_status_created` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `users_role_created` ON `users` (`role`,`created_at`);--> statement-breakpoint
CREATE INDEX `users_role_status` ON `users` (`role`,`status`,`suspended`);