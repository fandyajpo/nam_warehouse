CREATE TABLE `product_sizes` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `product_options`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_sizes_category_name_unique` ON `product_sizes` (`category_id`,`name`);--> statement-breakpoint
CREATE INDEX `product_sizes_category_idx` ON `product_sizes` (`category_id`);--> statement-breakpoint
INSERT OR IGNORE INTO `product_sizes` (`id`,`category_id`,`name`,`created_at`,`updated_at`)
SELECT 'seed-size-' || p.id || '-' || lower(replace(s.name, ' ', '-')), p.id, s.name, 1798500000000, 1798500000000
FROM `product_options` p
JOIN (SELECT 'XS' AS name UNION ALL SELECT 'S' UNION ALL SELECT 'M' UNION ALL SELECT 'L' UNION ALL SELECT 'XL' UNION ALL SELECT 'XXL' UNION ALL SELECT 'ALL SIZE' UNION ALL SELECT 'OTHER') s
WHERE p.kind = 'category';