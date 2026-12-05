CREATE TABLE `ai_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`agent` text NOT NULL,
	`model` text NOT NULL,
	`status` text NOT NULL,
	`tool_calls` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`duration_ms` integer NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ai_run_agent" CHECK("ai_runs"."agent" IN ('campus','projects','study')),
	CONSTRAINT "ai_run_status" CHECK("ai_runs"."status" IN ('success','error')),
	CONSTRAINT "ai_run_counts" CHECK("ai_runs"."tool_calls" >= 0 AND "ai_runs"."input_tokens" >= 0 AND "ai_runs"."output_tokens" >= 0 AND "ai_runs"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE INDEX `ai_runs_date_status` ON `ai_runs` (`created_at`,`status`);--> statement-breakpoint
CREATE INDEX `ai_runs_user_date` ON `ai_runs` (`user_id`,`created_at`);