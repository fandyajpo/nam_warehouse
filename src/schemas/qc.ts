import { z } from "zod";
import { CHECK_RESULTS, FINAL_DECISIONS, PARAMETER_KEYS, RECORD_STATUSES } from "@/types/domain";

const MAX_QUANTITY = 1_000_000;

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const receivingDateSchema = z
  .string()
  .trim()
  .refine(isValidDateString, "Enter a valid date in YYYY-MM-DD format.");

export const quantitySchema = z
  .number({ error: "Enter a whole number." })
  .int("Use a whole number.")
  .min(0, "Quantity cannot be negative.")
  .max(MAX_QUANTITY, "Quantity is too large.");

export const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer.`)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const optionNameSchema = optionalTrimmed(40);
const sizeSchema = optionNameSchema;

export const quantitySummaryInputSchema = z.object({
  passQuantity: quantitySchema.default(0),
  reworkQuantity: quantitySchema.default(0),
  rejectQuantity: quantitySchema.default(0),
});

export const qcCheckInputSchema = z.object({
  parameterKey: z.enum(PARAMETER_KEYS),
  result: z.enum(CHECK_RESULTS),
  notes: z
    .string()
    .trim()
    .max(1000, "Use 1000 characters or fewer.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export const receivingRecordInputSchema = z
  .object({
    receivingDate: receivingDateSchema,
    supplier: z.string().trim().min(2, "Supplier or production is required.").max(150),
    product: z.string().trim().min(2, "Product is required.").max(150),
    category: optionNameSchema,
    color: optionNameSchema,
    size: sizeSchema.optional(),
    totalReceived: quantitySchema,
    receivedBy: z.string().trim().min(2, "Received by is required.").max(150),
    qcBy: z
      .union([z.string().trim(), z.null()])
      .optional()
      .transform((value) => (typeof value === "string" && value.length > 0 ? value : value === null || value === "" ? null : undefined)),
    notes: optionalTrimmed(2000),
    summary: quantitySummaryInputSchema,
    checks: z.array(qcCheckInputSchema).max(PARAMETER_KEYS.length).default([]),
    finalDecision: z.enum(FINAL_DECISIONS).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.checks.forEach((check, index) => {
      if (seen.has(check.parameterKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["checks", index, "parameterKey"],
          message: "Each inspection parameter can appear only once.",
        });
      }
      seen.add(check.parameterKey);
    });
  });

export type ReceivingRecordInput = z.input<typeof receivingRecordInputSchema>;
export type ReceivingRecordParsed = z.output<typeof receivingRecordInputSchema>;

export const reopenRecordSchema = z.object({
  reason: z.string().trim().min(5, "Give a short reason for reopening.").max(500),
});

export const deleteRecordsSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, "Select at least one record.").max(200, "Select 200 records or fewer."),
});

export const csvImportSchema = z.object({
  csv: z
    .string()
    .min(1, "Choose a CSV file or paste CSV text.")
    .max(300_000, "The CSV file is too large. Split it into smaller files."),
});

export const rollbackRecordSchema = z.object({
  auditId: z.string().trim().min(1, "Choose a history entry to restore."),
});

export const RECORD_SORT_FIELDS = [
  "receivingNumber",
  "receivingDate",
  "supplier",
  "product",
  "totalReceived",
  "status",
  "finalDecision",
  "createdAt",
  "updatedAt",
] as const;
export type RecordSortField = (typeof RECORD_SORT_FIELDS)[number];

export const recordListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  dateFrom: receivingDateSchema.optional(),
  dateTo: receivingDateSchema.optional(),
  qcBy: z.string().trim().min(1).optional(),
  supplier: z.string().trim().max(150).optional(),
  product: z.string().trim().max(150).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  finalDecision: z.enum(FINAL_DECISIONS).optional(),
  sortBy: z.enum(RECORD_SORT_FIELDS).default("receivingDate"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type RecordListQuery = z.output<typeof recordListQuerySchema>;
export type RecordListQueryInput = z.input<typeof recordListQuerySchema>;

/** Dashboard and report filters (date range + record attributes). */
export const analyticsFilterSchema = z.object({
  dateFrom: receivingDateSchema.optional(),
  dateTo: receivingDateSchema.optional(),
  qcBy: z.string().trim().min(1).optional(),
  supplier: z.string().trim().max(150).optional(),
  product: z.string().trim().max(150).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  finalDecision: z.enum(FINAL_DECISIONS).optional(),
});

export type AnalyticsFilter = z.output<typeof analyticsFilterSchema>;

export const REPORT_TYPES = ["records", "employees", "suppliers", "daily"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const reportQuerySchema = analyticsFilterSchema.extend({
  type: z.enum(REPORT_TYPES).default("records"),
});

export type ReportQuery = z.output<typeof reportQuerySchema>;

export const dashboardQuerySchema = analyticsFilterSchema.extend({
  range: z.enum(["7d", "30d", "90d", "all"]).optional(),
});

export type DashboardQuery = z.output<typeof dashboardQuerySchema>;
