CREATE TABLE `experience` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`points` integer NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "experience_points" CHECK(("experience"."kind"='profile' AND "experience"."points"=10) OR ("experience"."kind"='help' AND "experience"."points"=20) OR ("experience"."kind"='project' AND "experience"."points"=100))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `experience_once` ON `experience` (`user_id`,`kind`,`source`);--> statement-breakpoint
CREATE TABLE `project_completions` (
	`project_id` text PRIMARY KEY NOT NULL,
	`approved_by` text NOT NULL,
	`evidence` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

--> statement-breakpoint
-- XP is awarded by SQLite in the same transaction as the qualifying action.
CREATE TRIGGER xp_profile AFTER UPDATE ON users
WHEN NEW.status='approved' AND NEW.suspended=0 AND length(trim(NEW.bio))>=20 AND length(trim(NEW.skills))>=2 AND length(trim(NEW.learning))>=2 AND length(trim(NEW.program))>=2 AND length(trim(NEW.group_name))>=2
BEGIN
 INSERT OR IGNORE INTO experience(user_id,kind,source,points) VALUES(NEW.id,'profile',NEW.id,10);
END;
--> statement-breakpoint
CREATE TRIGGER xp_help AFTER INSERT ON reviews
BEGIN
 INSERT OR IGNORE INTO experience(user_id,kind,source,points)
 SELECT m.host_id,'help',m.id,20 FROM meetings m JOIN users u ON u.id=m.host_id
 WHERE m.id=NEW.meeting_id AND m.status='completed' AND NEW.author_id=m.guest_id
 AND datetime(m.starts,'+60 minutes')<=datetime('now') AND u.status='approved' AND u.suspended=0;
END;
--> statement-breakpoint
CREATE TRIGGER xp_project AFTER INSERT ON project_completions
BEGIN
 INSERT OR IGNORE INTO experience(user_id,kind,source,points)
 SELECT m.user_id,'project',m.project_id,100 FROM members m JOIN users u ON u.id=m.user_id
 WHERE m.project_id=NEW.project_id AND u.status='approved' AND u.suspended=0;
END;
