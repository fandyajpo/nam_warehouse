PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_receiving_records` (
	`id` text PRIMARY KEY NOT NULL,
	`receiving_number` text NOT NULL,
	`receiving_date` text NOT NULL,
	`supplier` text NOT NULL,
	`product` text NOT NULL,
	`collection` text,
	`total_received` integer NOT NULL,
	`received_by` text NOT NULL,
	`created_by` text NOT NULL,
	`qc_by` text,
	`final_decision` text,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`submitted_at` integer,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`qc_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "receiving_records_total_non_negative" CHECK("__new_receiving_records"."total_received" >= 0),
	CONSTRAINT "receiving_records_status_valid" CHECK("__new_receiving_records"."status" IN ('DRAFT', 'SUBMITTED', 'REOPENED')),
	CONSTRAINT "receiving_records_decision_valid" CHECK("__new_receiving_records"."final_decision" IS NULL OR "__new_receiving_records"."final_decision" IN ('PASS', 'PARTIAL_PASS', 'HOLD', 'REJECT'))
);
--> statement-breakpoint
INSERT INTO `__new_receiving_records`("id", "receiving_number", "receiving_date", "supplier", "product", "collection", "total_received", "received_by", "created_by", "qc_by", "final_decision", "status", "notes", "created_at", "updated_at", "submitted_at") SELECT "id", "receiving_number", "receiving_date", "supplier", "product", "collection", "total_received", "received_by", "created_by", "qc_by", "final_decision", "status", "notes", "created_at", "updated_at", "submitted_at" FROM `receiving_records`;--> statement-breakpoint
DROP TABLE `receiving_records`;--> statement-breakpoint
ALTER TABLE `__new_receiving_records` RENAME TO `receiving_records`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `receiving_records_number_unique` ON `receiving_records` (`receiving_number`);--> statement-breakpoint
CREATE INDEX `receiving_records_status_idx` ON `receiving_records` (`status`);--> statement-breakpoint
CREATE INDEX `receiving_records_qc_by_idx` ON `receiving_records` (`qc_by`);--> statement-breakpoint
CREATE INDEX `receiving_records_created_by_idx` ON `receiving_records` (`created_by`);--> statement-breakpoint
CREATE INDEX `receiving_records_date_idx` ON `receiving_records` (`receiving_date`);--> statement-breakpoint
CREATE INDEX `receiving_records_supplier_idx` ON `receiving_records` (`supplier`);--> statement-breakpoint
CREATE INDEX `receiving_records_decision_idx` ON `receiving_records` (`final_decision`);