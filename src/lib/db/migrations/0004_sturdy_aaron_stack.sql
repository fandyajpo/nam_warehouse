CREATE TABLE `product_options` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "product_options_kind_valid" CHECK("product_options"."kind" IN ('category', 'color'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_options_kind_name_unique` ON `product_options` (`kind`,`name`);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-sandal','category','SANDAL',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-bag','category','BAG',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-handbag','category','HANDBAG',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-wallet','category','WALLET',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-belt','category','BELT',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-shoes','category','SHOES',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-jacket','category','JACKET',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-accessories','category','ACCESSORIES',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-category-other','category','OTHER',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-black','color','BLACK',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-brown','color','BROWN',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-tan','color','TAN',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-beige','color','BEIGE',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-cream','color','CREAM',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-white','color','WHITE',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-red','color','RED',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-blue','color','BLUE',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-green','color','GREEN',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-grey','color','GREY',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-gold','color','GOLD',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-silver','color','SILVER',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-multicolor','color','MULTICOLOR',1798500000000,1798500000000);--> statement-breakpoint
INSERT OR IGNORE INTO `product_options` (`id`,`kind`,`name`,`created_at`,`updated_at`) VALUES ('seed-color-other','color','OTHER',1798500000000,1798500000000);