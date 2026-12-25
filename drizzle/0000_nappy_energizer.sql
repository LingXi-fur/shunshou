CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`tool` text NOT NULL,
	`category` text NOT NULL,
	`message` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feedback_created` ON `feedback` (`created`);--> statement-breakpoint
CREATE TABLE `items` (
	`room` text NOT NULL,
	`id` text NOT NULL,
	`actor` text NOT NULL,
	`data` text NOT NULL,
	`bytes` integer DEFAULT 0 NOT NULL,
	`blob` text,
	`posted` integer NOT NULL,
	PRIMARY KEY(`room`, `id`),
	FOREIGN KEY (`room`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `items_actor` ON `items` (`room`,`actor`);--> statement-breakpoint
CREATE TABLE `limits` (
	`id` text PRIMARY KEY NOT NULL,
	`units` integer NOT NULL,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `limits_until` ON `limits` (`until`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`admin` text NOT NULL,
	`invite` text NOT NULL,
	`config` text NOT NULL,
	`created` integer NOT NULL,
	`expires` integer NOT NULL,
	`closed` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rooms_expires` ON `rooms` (`expires`);