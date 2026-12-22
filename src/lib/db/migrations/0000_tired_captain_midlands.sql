CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` text NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`password` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `account_provider_account_unique` ON `account` (`providerId`,`accountId`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expiresAt` integer NOT NULL,
	`token` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`userId`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer DEFAULT false NOT NULL,
	`image` text,
	`role` text DEFAULT 'EMPLOYEE' NOT NULL,
	`isActive` integer DEFAULT true NOT NULL,
	`mustSetPassword` integer DEFAULT false NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`old_value` text,
	`new_value` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `audit_logs_entity_idx` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_actor_idx` ON `audit_logs` (`actor_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_created_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `qc_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`receiving_id` text NOT NULL,
	`parameter_key` text NOT NULL,
	`result` text NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`receiving_id`) REFERENCES `receiving_records`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "qc_checks_parameter_valid" CHECK("qc_checks"."parameter_key" IN ('material_leather', 'color', 'size_dimension', 'shape_structure', 'stitching_thread', 'hardware_function', 'suede_transfer_powder', 'scratch_surface', 'hair_on_fur', 'mold_moisture')),
	CONSTRAINT "qc_checks_result_valid" CHECK("qc_checks"."result" IN ('OK', 'ISSUE'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qc_checks_receiving_parameter_unique` ON `qc_checks` (`receiving_id`,`parameter_key`);--> statement-breakpoint
CREATE INDEX `qc_checks_receiving_idx` ON `qc_checks` (`receiving_id`);--> statement-breakpoint
CREATE TABLE `qc_quantity_summary` (
	`id` text PRIMARY KEY NOT NULL,
	`receiving_id` text NOT NULL,
	`pass_quantity` integer DEFAULT 0 NOT NULL,
	`rework_quantity` integer DEFAULT 0 NOT NULL,
	`reject_quantity` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`receiving_id`) REFERENCES `receiving_records`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "qc_quantity_summary_non_negative" CHECK("qc_quantity_summary"."pass_quantity" >= 0 AND "qc_quantity_summary"."rework_quantity" >= 0 AND "qc_quantity_summary"."reject_quantity" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qc_quantity_summary_receiving_unique` ON `qc_quantity_summary` (`receiving_id`);--> statement-breakpoint
CREATE TABLE `receiving_records` (
	`id` text PRIMARY KEY NOT NULL,
	`receiving_number` text NOT NULL,
	`receiving_date` text NOT NULL,
	`supplier` text NOT NULL,
	`product` text NOT NULL,
	`collection` text,
	`total_received` integer NOT NULL,
	`received_by` text NOT NULL,
	`created_by` text NOT NULL,
	`qc_by` text NOT NULL,
	`final_decision` text,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`submitted_at` integer,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`qc_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "receiving_records_total_non_negative" CHECK("receiving_records"."total_received" >= 0),
	CONSTRAINT "receiving_records_status_valid" CHECK("receiving_records"."status" IN ('DRAFT', 'SUBMITTED', 'REOPENED')),
	CONSTRAINT "receiving_records_decision_valid" CHECK("receiving_records"."final_decision" IS NULL OR "receiving_records"."final_decision" IN ('PASS', 'PARTIAL_PASS', 'HOLD', 'REJECT'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `receiving_records_number_unique` ON `receiving_records` (`receiving_number`);--> statement-breakpoint
CREATE INDEX `receiving_records_status_idx` ON `receiving_records` (`status`);--> statement-breakpoint
CREATE INDEX `receiving_records_qc_by_idx` ON `receiving_records` (`qc_by`);--> statement-breakpoint
CREATE INDEX `receiving_records_created_by_idx` ON `receiving_records` (`created_by`);--> statement-breakpoint
CREATE INDEX `receiving_records_date_idx` ON `receiving_records` (`receiving_date`);--> statement-breakpoint
CREATE INDEX `receiving_records_supplier_idx` ON `receiving_records` (`supplier`);--> statement-breakpoint
CREATE INDEX `receiving_records_decision_idx` ON `receiving_records` (`final_decision`);--> statement-breakpoint
CREATE TABLE `receiving_sequences` (
	`prefix` text PRIMARY KEY NOT NULL,
	`last_value` integer NOT NULL
);
