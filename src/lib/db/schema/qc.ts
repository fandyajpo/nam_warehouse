import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { FinalDecision, ParameterKey, ProductOptionKind, RecordStatus } from "@/types/domain";
import { user } from "./auth";

export const receivingSequences = sqliteTable("receiving_sequences", {
  prefix: text("prefix").primaryKey(),
  lastValue: integer("last_value").notNull(),
});

export const receivingRecords = sqliteTable(
  "receiving_records",
  {
    id: text("id").primaryKey(),
    receivingNumber: text("receiving_number").notNull(),
    /** Business date, stored as YYYY-MM-DD. */
    receivingDate: text("receiving_date").notNull(),
    supplier: text("supplier").notNull(),
    product: text("product").notNull(),
    category: text("category"),
    color: text("color"),
    size: text("size"),
    totalReceived: integer("total_received").notNull(),
    /** Name of the person who physically received the goods. */
    receivedBy: text("received_by").notNull(),
    /** User who created the record. */
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    /** Active employee responsible for performing QC. Optional. */
    qcBy: text("qc_by").references(() => user.id, { onDelete: "restrict" }),
    finalDecision: text("final_decision").$type<FinalDecision>(),
    status: text("status").$type<RecordStatus>().notNull().default("DRAFT"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("receiving_records_number_unique").on(t.receivingNumber),
    index("receiving_records_status_idx").on(t.status),
    index("receiving_records_qc_by_idx").on(t.qcBy),
    index("receiving_records_created_by_idx").on(t.createdBy),
    index("receiving_records_date_idx").on(t.receivingDate),
    index("receiving_records_supplier_idx").on(t.supplier),
    index("receiving_records_decision_idx").on(t.finalDecision),
    check("receiving_records_total_non_negative", sql`${t.totalReceived} >= 0`),
    check(
      "receiving_records_status_valid",
      sql`${t.status} IN ('DRAFT', 'SUBMITTED', 'REOPENED')`,
    ),
    check(
      "receiving_records_decision_valid",
      sql`${t.finalDecision} IS NULL OR ${t.finalDecision} IN ('PASS', 'PARTIAL_PASS', 'HOLD', 'REJECT')`,
    ),
  ],
);

export const qcQuantitySummary = sqliteTable(
  "qc_quantity_summary",
  {
    id: text("id").primaryKey(),
    receivingId: text("receiving_id")
      .notNull()
      .references(() => receivingRecords.id, { onDelete: "cascade" }),
    passQuantity: integer("pass_quantity").notNull().default(0),
    reworkQuantity: integer("rework_quantity").notNull().default(0),
    rejectQuantity: integer("reject_quantity").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("qc_quantity_summary_receiving_unique").on(t.receivingId),
    check(
      "qc_quantity_summary_non_negative",
      sql`${t.passQuantity} >= 0 AND ${t.reworkQuantity} >= 0 AND ${t.rejectQuantity} >= 0`,
    ),
  ],
);

export const qcChecks = sqliteTable(
  "qc_checks",
  {
    id: text("id").primaryKey(),
    receivingId: text("receiving_id")
      .notNull()
      .references(() => receivingRecords.id, { onDelete: "cascade" }),
    parameterKey: text("parameter_key").$type<ParameterKey>().notNull(),
    result: text("result").$type<"OK" | "ISSUE">().notNull(),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("qc_checks_receiving_parameter_unique").on(t.receivingId, t.parameterKey),
    index("qc_checks_receiving_idx").on(t.receivingId),
    check(
      "qc_checks_parameter_valid",
      sql`${t.parameterKey} IN ('material_leather', 'color', 'size_dimension', 'shape_structure', 'stitching_thread', 'hardware_function', 'suede_transfer_powder', 'scratch_surface', 'hair_on_fur', 'mold_moisture')`,
    ),
    check("qc_checks_result_valid", sql`${t.result} IN ('OK', 'ISSUE')`),
  ],
);

export const productOptions = sqliteTable(
  "product_options",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<ProductOptionKind>().notNull(),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("product_options_kind_name_unique").on(t.kind, t.name),
    check("product_options_kind_valid", sql`${t.kind} IN ('category', 'color')`),
  ],
);

export const productSizes = sqliteTable(
  "product_sizes",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => productOptions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("product_sizes_category_name_unique").on(t.categoryId, t.name),
    index("product_sizes_category_idx").on(t.categoryId),
  ],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    /** JSON string snapshot before the change. */
    oldValue: text("old_value"),
    /** JSON string snapshot after the change. */
    newValue: text("new_value"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_actor_idx").on(t.actorId),
    index("audit_logs_created_idx").on(t.createdAt),
  ],
);
