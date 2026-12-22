import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { ParameterKey } from "@/types/domain";

/**
 * Super Admin-configurable inspection parameter labels and display order.
 * Rows are keyed by the fixed parameter keys; a missing row falls back to the
 * defaults in `src/features/qc/constants.ts`.
 */
export const inspectionParameters = sqliteTable(
  "inspection_parameters",
  {
    key: text("key").$type<ParameterKey>().primaryKey(),
    label: text("label").notNull(),
    position: integer("position").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    check(
      "inspection_parameters_key_valid",
      sql`${t.key} IN ('material_leather', 'color', 'size_dimension', 'shape_structure', 'stitching_thread', 'hardware_function', 'suede_transfer_powder', 'scratch_surface', 'hair_on_fur', 'mold_moisture')`,
    ),
    check("inspection_parameters_position_range", sql`${t.position} >= 1 AND ${t.position} <= 10`),
    check("inspection_parameters_label_length", sql`length(${t.label}) >= 2 AND length(${t.label}) <= 80`),
  ],
);
