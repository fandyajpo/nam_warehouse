CREATE TABLE `inspection_parameters` (
	`key` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`position` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "inspection_parameters_key_valid" CHECK("inspection_parameters"."key" IN ('material_leather', 'color', 'size_dimension', 'shape_structure', 'stitching_thread', 'hardware_function', 'suede_transfer_powder', 'scratch_surface', 'hair_on_fur', 'mold_moisture')),
	CONSTRAINT "inspection_parameters_position_range" CHECK("inspection_parameters"."position" >= 1 AND "inspection_parameters"."position" <= 10),
	CONSTRAINT "inspection_parameters_label_length" CHECK(length("inspection_parameters"."label") >= 2 AND length("inspection_parameters"."label") <= 80)
);
