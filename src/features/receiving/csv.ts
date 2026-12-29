import { FINAL_DECISIONS } from "@/types/domain";
import type { FinalDecision } from "@/types/domain";
import { receivingRecordInputSchema } from "@/schemas/qc";
import type { ReceivingRecordInput } from "@/schemas/qc";

export const MAX_IMPORT_ROWS = 500;

/** Column order for the downloadable template. */
export const CSV_TEMPLATE_HEADERS = [
  "receiving_date",
  "supplier",
  "product",
  "category",
  "color",
  "size",
  "total_received",
  "received_by",
  "qc_by_email",
  "pass",
  "rework",
  "reject",
  "final_decision",
  "notes",
] as const;

export const CSV_TEMPLATE = buildRecordCsvTemplate();

/** Build a CSV template. Uses the current option values when they are given. */
export function buildRecordCsvTemplate(values?: {
  category?: string | undefined;
  color?: string | undefined;
  size?: string | undefined;
}): string {
  const category = values?.category || "BAG";
  const color = values?.color || "BROWN";
  const size = values?.size || "M";
  return `${CSV_TEMPLATE_HEADERS.join(",")}\n2026-01-15,PT Contoh Kulit,Leather Tote Bag,${category},${color},${size},100,Rina,employee@company.com,90,8,2,PARTIAL_PASS,Imported from old spreadsheet\n`;
}

const HEADER_ALIASES: Record<string, string> = {
  receiving_date: "receiving_date",
  date: "receiving_date",
  receivingdate: "receiving_date",
  supplier: "supplier",
  supplier_production: "supplier",
  product: "product",
  category: "category",
  color: "color",
  colour: "color",
  size: "size",
  total_received: "total_received",
  total: "total_received",
  received: "total_received",
  received_by: "received_by",
  qc_by_email: "qc_by_email",
  qc_email: "qc_by_email",
  qc_by: "qc_by_email",
  pass: "pass",
  pass_quantity: "pass",
  pass_qty: "pass",
  rework: "rework",
  rework_quantity: "rework",
  rework_qty: "rework",
  reject: "reject",
  reject_quantity: "reject",
  reject_qty: "reject",
  final_decision: "final_decision",
  decision: "final_decision",
  notes: "notes",
  note: "notes",
};

const REQUIRED_HEADERS = ["receiving_date", "supplier", "product", "total_received", "received_by"] as const;

export interface CsvRecordFields {
  receivingDate: string;
  supplier: string;
  product: string;
  category: string;
  color: string;
  size: string;
  totalReceived: number;
  receivedBy: string;
  qcByEmail: string;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
  finalDecision: FinalDecision | undefined;
  notes: string;
}

export interface ParsedCsvRow extends CsvRecordFields {
  /** 1-based line number in the source file (header is line 1). */
  line: number;
  errors: string[];
}

/** Map parsed CSV values to the record input used for validation and import. */
export function csvRowToRecordInput(row: CsvRecordFields): ReceivingRecordInput {
  return {
    receivingDate: row.receivingDate,
    supplier: row.supplier,
    product: row.product,
    category: row.category.trim().length > 0 ? row.category.trim() : undefined,
    color: row.color.trim().length > 0 ? row.color.trim() : undefined,
    size: row.size.trim().length > 0 ? row.size.trim() : undefined,
    totalReceived: row.totalReceived,
    receivedBy: row.receivedBy,
    notes: row.notes.length > 0 ? row.notes : undefined,
    summary: {
      passQuantity: row.passQuantity,
      reworkQuantity: row.reworkQuantity,
      rejectQuantity: row.rejectQuantity,
    },
    checks: [],
    finalDecision: row.finalDecision ?? null,
  };
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  /** Fatal problem that stops the whole file (for example a missing column). */
  fatal: string | null;
  validCount: number;
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/** Small RFC-4180 style CSV reader. Handles quotes, commas and newlines inside quotes. */
export function readCsvCells(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim().length > 0)) rows.push(row);
  return rows;
}

function parseInteger(raw: string, label: string, errors: string[], required: boolean): number {
  const text = raw.trim();
  if (text.length === 0) {
    if (required) errors.push(`${label} is required.`);
    return 0;
  }
  if (!/^\d+$/.test(text)) {
    errors.push(`${label} must be a whole number of 0 or more.`);
    return 0;
  }
  return Number.parseInt(text, 10);
}

function parseDecision(raw: string, errors: string[]): FinalDecision | undefined {
  const text = raw.trim();
  if (text.length === 0) return undefined;
  const normalized = text.toUpperCase().replace(/[\s-]+/g, "_");
  if ((FINAL_DECISIONS as readonly string[]).includes(normalized)) {
    return normalized as FinalDecision;
  }
  errors.push(`Final decision "${text}" is not valid. Use PASS, PARTIAL_PASS, HOLD, or REJECT.`);
  return undefined;
}

/** Parse a CSV file into record rows and per-row error messages. */
export function parseReceivingCsv(csvText: string): CsvParseResult {
  const cells = readCsvCells(csvText ?? "");
  if (cells.length === 0) {
    return { rows: [], fatal: "The file is empty. Add a header row and at least one record.", validCount: 0 };
  }
  const rawHeaders = cells[0] ?? [];
  const headerIndexes = new Map<string, number>();
  rawHeaders.forEach((header, index) => {
    const canonical = HEADER_ALIASES[normalizeHeader(header)];
    if (canonical && !headerIndexes.has(canonical)) headerIndexes.set(canonical, index);
  });
  const missing = REQUIRED_HEADERS.filter((header) => !headerIndexes.has(header));
  if (missing.length > 0) {
    return {
      rows: [],
      fatal: `Missing required column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}. Download the template to see the expected columns.`,
      validCount: 0,
    };
  }

  const dataCells = cells.slice(1);
  if (dataCells.length === 0) {
    return { rows: [], fatal: "The file has a header row but no records.", validCount: 0 };
  }
  if (dataCells.length > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      fatal: `The file has ${dataCells.length} rows. Import ${MAX_IMPORT_ROWS} rows or fewer at a time.`,
      validCount: 0,
    };
  }

  const rows: ParsedCsvRow[] = dataCells.map((cellsForRow, index) => {
    const line = index + 2;
    const errors: string[] = [];
    const value = (key: string): string => {
      const columnIndex = headerIndexes.get(key);
      if (columnIndex === undefined) return "";
      return (cellsForRow[columnIndex] ?? "").trim();
    };

    const receivingDate = value("receiving_date");
    const supplier = value("supplier");
    const product = value("product");
    const category = value("category");
    const color = value("color");
    const size = value("size");
    const receivedBy = value("received_by");
    const qcByEmail = value("qc_by_email").toLowerCase();
    const notes = value("notes");
    const totalReceived = parseInteger(value("total_received"), "Total received", errors, true);
    const passQuantity = parseInteger(value("pass"), "PASS quantity", errors, false);
    const reworkQuantity = parseInteger(value("rework"), "Rework quantity", errors, false);
    const rejectQuantity = parseInteger(value("reject"), "REJECT quantity", errors, false);
    const finalDecision = parseDecision(value("final_decision"), errors);

    if (qcByEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(qcByEmail)) {
      errors.push(`QC by email "${qcByEmail}" is not a valid email address.`);
    }

    const fields: CsvRecordFields = {
      receivingDate,
      supplier,
      product,
      category,
      color,
      size,
      totalReceived,
      receivedBy,
      qcByEmail,
      passQuantity,
      reworkQuantity,
      rejectQuantity,
      finalDecision,
      notes,
    };
    const parsed = receivingRecordInputSchema.safeParse(csvRowToRecordInput(fields));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path.map(String).join(".");
        errors.push(field ? `${field}: ${issue.message}` : issue.message);
      }
    }

    return { line, ...fields, errors: [...new Set(errors)] };
  });

  return {
    rows,
    fatal: null,
    validCount: rows.filter((row) => row.errors.length === 0).length,
  };
}
