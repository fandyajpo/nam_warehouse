import { and, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { receivingRecords, user } from "@/lib/db/schema";
import { AppError, badRequest, forbidden } from "@/lib/errors";
import { isAdminRole } from "@/lib/permissions";
import { csvImportSchema } from "@/schemas/qc";
import type { Actor } from "@/types/domain";
import { csvRowToRecordInput, parseReceivingCsv } from "@/features/receiving/csv";
import { createQcService } from "./qc-service";

export interface CsvImportIssue {
  line: number;
  message: string;
}

export interface CsvImportResult {
  total: number;
  created: number;
  skipped: number;
  failed: number;
  errors: CsvImportIssue[];
  skippedRows: CsvImportIssue[];
}

function normalizeDuplicateText(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Key used to find records that already exist. Ignores letter case and extra spaces. */
export function recordDuplicateKey(input: {
  receivingDate: string;
  supplier: string;
  product: string;
  category?: string | null;
  color?: string | null;
  size?: string | null;
  totalReceived: number;
  receivedBy: string;
}): string {
  return [
    input.receivingDate,
    normalizeDuplicateText(input.supplier),
    normalizeDuplicateText(input.product),
    normalizeDuplicateText(input.category),
    normalizeDuplicateText(input.color),
    normalizeDuplicateText(input.size),
    String(input.totalReceived),
    normalizeDuplicateText(input.receivedBy),
  ].join("|");
}

export function createRecordImportService({ db }: { db: Database }) {
  const qcService = createQcService({ db });

  /**
   * Import records from CSV as DRAFT records. Valid rows are created and
   * invalid rows are reported by line number. Rows that match an existing
   * record, or an earlier row in the same file, are skipped. Admin and Super
   * Admin only.
   */
  async function importRecords(
    actor: Actor,
    rawInput: Record<string, unknown>,
  ): Promise<CsvImportResult> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    if (!isAdminRole(actor.role)) {
      throw forbidden("Only an administrator can import records.");
    }
    const input = csvImportSchema.parse(rawInput);
    const parsed = parseReceivingCsv(input.csv);
    if (parsed.fatal) throw badRequest(parsed.fatal, "CSV_INVALID");

    const employees = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(and(eq(user.isActive, true), eq(user.role, "EMPLOYEE")));
    const employeeByEmail = new Map(employees.map((row) => [row.email.toLowerCase(), row.id]));

    const existingRows = await db
      .select({
        receivingNumber: receivingRecords.receivingNumber,
        receivingDate: receivingRecords.receivingDate,
        supplier: receivingRecords.supplier,
        product: receivingRecords.product,
        category: receivingRecords.category,
        color: receivingRecords.color,
        size: receivingRecords.size,
        totalReceived: receivingRecords.totalReceived,
        receivedBy: receivingRecords.receivedBy,
      })
      .from(receivingRecords);
    const existingByKey = new Map(
      existingRows.map((row) => [recordDuplicateKey(row), row.receivingNumber]),
    );

    const errors: CsvImportIssue[] = [];
    const skippedRows: CsvImportIssue[] = [];
    const seenInFile = new Map<string, number>();
    let created = 0;

    for (const row of parsed.rows) {
      if (row.errors.length > 0) {
        errors.push({ line: row.line, message: row.errors.join(" ") });
        continue;
      }
      const duplicateKey = recordDuplicateKey(row);
      const existingNumber = existingByKey.get(duplicateKey);
      if (existingNumber) {
        skippedRows.push({
          line: row.line,
          message: `Skipped: matches existing record ${existingNumber}.`,
        });
        continue;
      }
      const earlierLine = seenInFile.get(duplicateKey);
      if (earlierLine !== undefined) {
        skippedRows.push({
          line: row.line,
          message: `Skipped: duplicate of line ${earlierLine} in this file.`,
        });
        continue;
      }
      let qcBy: string | undefined;
      if (row.qcByEmail) {
        const employeeId = employeeByEmail.get(row.qcByEmail);
        if (!employeeId) {
          errors.push({
            line: row.line,
            message: `QC by email "${row.qcByEmail}" is not an active employee. Leave the column empty to assign no QC person.`,
          });
          continue;
        }
        qcBy = employeeId;
      }
      try {
        await qcService.createRecord(actor, {
          ...csvRowToRecordInput(row),
          qcBy: qcBy ?? null,
        });
        created += 1;
        seenInFile.set(duplicateKey, row.line);
      } catch (error) {
        errors.push({
          line: row.line,
          message: error instanceof AppError ? error.message : "Could not import this row.",
        });
      }
    }

    errors.sort((a, b) => a.line - b.line);
    skippedRows.sort((a, b) => a.line - b.line);
    return {
      total: parsed.rows.length,
      created,
      skipped: skippedRows.length,
      failed: errors.length,
      errors,
      skippedRows,
    };
  }

  return { importRecords };
}

export type RecordImportService = ReturnType<typeof createRecordImportService>;
