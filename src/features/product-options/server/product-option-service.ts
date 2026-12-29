import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { productOptions, productSizes, receivingRecords } from "@/lib/db/schema";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { isAdminRole } from "@/lib/permissions";
import { readCsvCells } from "@/features/receiving/csv";
import {
  copyProductSizesSchema,
  createProductOptionSchema,
  createProductSizesSchema,
  createProductSizeSchema,
  importProductOptionsSchema,
  productOptionNameSchema,
  productSizeNameSchema,
  updateProductOptionSchema,
  updateProductSizeSchema,
} from "@/schemas/product-options";
import type { Actor, ProductOptionKind } from "@/types/domain";

export interface ProductOptionDto {
  id: string;
  kind: ProductOptionKind;
  name: string;
  usage: number;
}

export interface ProductSizeDto {
  id: string;
  categoryId: string;
  name: string;
  usage: number;
}

export interface LastUsedOptionsDto {
  category: string | null;
  color: string | null;
  size: string | null;
}

export interface ProductOptionsDto {
  categories: ProductOptionDto[];
  colors: ProductOptionDto[];
  sizes: ProductSizeDto[];
  lastUsed: LastUsedOptionsDto | null;
}

export interface ImportOptionsError {
  line: number;
  message: string;
}

export interface ImportOptionsResult {
  categoriesAdded: number;
  colorsAdded: number;
  sizesAdded: number;
  skipped: number;
  errors: ImportOptionsError[];
}

function toDto(row: { id: string; kind: ProductOptionKind; name: string; usage: number }): ProductOptionDto {
  return { id: row.id, kind: row.kind, name: row.name, usage: row.usage };
}

function assertActiveActor(actor: Actor): void {
  if (!actor.isActive) throw forbidden("Your account is inactive.");
}

function assertAdmin(actor: Actor): void {
  if (!isAdminRole(actor.role)) {
    throw forbidden("Only an administrator can manage categories, colors, and sizes.");
  }
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function createProductOptionService({ db }: { db: Database }) {
  async function nameExists(kind: ProductOptionKind, name: string, excludeId?: string): Promise<boolean> {
    const rows = await db
      .select({ id: productOptions.id, name: productOptions.name })
      .from(productOptions)
      .where(eq(productOptions.kind, kind));
    const normalized = normalizeName(name);
    return rows.some((row) => row.id !== excludeId && normalizeName(row.name) === normalized);
  }

  async function sizeNameExists(categoryId: string, name: string, excludeId?: string): Promise<boolean> {
    const rows = await db
      .select({ id: productSizes.id, name: productSizes.name })
      .from(productSizes)
      .where(eq(productSizes.categoryId, categoryId));
    const normalized = normalizeName(name);
    return rows.some((row) => row.id !== excludeId && normalizeName(row.name) === normalized);
  }

  async function findCategory(categoryId: string): Promise<{ id: string; name: string } | undefined> {
    const [category] = await db
      .select({ id: productOptions.id, name: productOptions.name })
      .from(productOptions)
      .where(and(eq(productOptions.id, categoryId), eq(productOptions.kind, "category")))
      .limit(1);
    return category;
  }

  /** Every active user can read the lists to fill the form. */
  async function listOptions(actor: Actor): Promise<ProductOptionsDto> {
    assertActiveActor(actor);
    const rows = await db
      .select({ id: productOptions.id, kind: productOptions.kind, name: productOptions.name })
      .from(productOptions)
      .orderBy(asc(productOptions.name));
    const sizeRows = await db
      .select({ id: productSizes.id, categoryId: productSizes.categoryId, name: productSizes.name })
      .from(productSizes)
      .orderBy(asc(productSizes.name));

    const recordRows = await db
      .select({
        category: receivingRecords.category,
        color: receivingRecords.color,
        size: receivingRecords.size,
      })
      .from(receivingRecords);

    const categoryUsage = new Map<string, number>();
    const colorUsage = new Map<string, number>();
    const sizeUsage = new Map<string, number>();
    for (const record of recordRows) {
      const category = normalizeName(record.category ?? "");
      const color = normalizeName(record.color ?? "");
      const size = normalizeName(record.size ?? "");
      if (category) categoryUsage.set(category, (categoryUsage.get(category) ?? 0) + 1);
      if (color) colorUsage.set(color, (colorUsage.get(color) ?? 0) + 1);
      if (category && size) {
        const key = `${category}|${size}`;
        sizeUsage.set(key, (sizeUsage.get(key) ?? 0) + 1);
      }
    }

    const categoryRows = rows.filter((row) => row.kind === "category");
    const categoryNameById = new Map(categoryRows.map((row) => [row.id, normalizeName(row.name)]));
    const [last] = await db
      .select({
        category: receivingRecords.category,
        color: receivingRecords.color,
        size: receivingRecords.size,
      })
      .from(receivingRecords)
      .where(eq(receivingRecords.createdBy, actor.id))
      .orderBy(desc(receivingRecords.createdAt))
      .limit(1);

    return {
      categories: categoryRows.map((row) =>
        toDto({ ...row, usage: categoryUsage.get(normalizeName(row.name)) ?? 0 }),
      ),
      colors: rows
        .filter((row) => row.kind === "color")
        .map((row) => toDto({ ...row, usage: colorUsage.get(normalizeName(row.name)) ?? 0 })),
      sizes: sizeRows.map((row) => {
        const categoryName = categoryNameById.get(row.categoryId) ?? "";
        return {
          ...row,
          usage: sizeUsage.get(`${categoryName}|${normalizeName(row.name)}`) ?? 0,
        };
      }),
      lastUsed: last
        ? { category: last.category, color: last.color, size: last.size }
        : null,
    };
  }

  async function createOption(actor: Actor, rawInput: unknown): Promise<ProductOptionDto> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = createProductOptionSchema.parse(rawInput);
    if (await nameExists(input.kind, input.name)) {
      throw conflict("This option already exists.", "OPTION_EXISTS");
    }
    const now = new Date();
    const row = { id: randomUUID(), kind: input.kind, name: input.name };
    await db.insert(productOptions).values({ ...row, createdAt: now, updatedAt: now });
    return { ...row, usage: 0 };
  }

  async function updateOption(actor: Actor, id: string, rawInput: unknown): Promise<ProductOptionDto> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = updateProductOptionSchema.parse(rawInput);
    const [existing] = await db
      .select({ id: productOptions.id, kind: productOptions.kind, name: productOptions.name })
      .from(productOptions)
      .where(eq(productOptions.id, id))
      .limit(1);
    if (!existing) throw notFound("This option was not found.");
    if (await nameExists(existing.kind, input.name, id)) {
      throw conflict("This option already exists.", "OPTION_EXISTS");
    }
    if (existing.name !== input.name) {
      await db
        .update(productOptions)
        .set({ name: input.name, updatedAt: new Date() })
        .where(eq(productOptions.id, id));
    }
    return { ...existing, name: input.name, usage: 0 };
  }

  async function deleteOption(actor: Actor, id: string): Promise<{ deleted: boolean }> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const [existing] = await db
      .select({ id: productOptions.id, kind: productOptions.kind })
      .from(productOptions)
      .where(eq(productOptions.id, id))
      .limit(1);
    if (!existing) throw notFound("This option was not found.");
    await db.transaction(async (tx) => {
      if (existing.kind === "category") {
        await tx.delete(productSizes).where(eq(productSizes.categoryId, id));
      }
      await tx.delete(productOptions).where(eq(productOptions.id, id));
    });
    return { deleted: true };
  }

  async function createSize(actor: Actor, rawInput: unknown): Promise<ProductSizeDto> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = createProductSizeSchema.parse(rawInput);
    const category = await findCategory(input.categoryId);
    if (!category) throw badRequest("Choose a valid category.", "INVALID_CATEGORY", { field: "categoryId" });
    if (await sizeNameExists(category.id, input.name)) {
      throw conflict("This size already exists for this category.", "OPTION_EXISTS");
    }
    const now = new Date();
    const row = { id: randomUUID(), categoryId: category.id, name: input.name };
    await db.insert(productSizes).values({ ...row, createdAt: now, updatedAt: now });
    return { ...row, usage: 0 };
  }

  /** Add many sizes to one category. Names that already exist are skipped. */
  async function createSizes(
    actor: Actor,
    rawInput: unknown,
  ): Promise<{ created: number; skipped: number; names: string[] }> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = createProductSizesSchema.parse(rawInput);
    const category = await findCategory(input.categoryId);
    if (!category) throw badRequest("Choose a valid category.", "INVALID_CATEGORY", { field: "categoryId" });
    const existing = await db
      .select({ id: productSizes.id, name: productSizes.name })
      .from(productSizes)
      .where(eq(productSizes.categoryId, category.id));
    const seen = new Set(existing.map((row) => normalizeName(row.name)));
    const unique: string[] = [];
    for (const name of input.names) {
      const key = normalizeName(name);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(name.trim());
    }
    const now = new Date();
    if (unique.length > 0) {
      await db.insert(productSizes).values(
        unique.map((name) => ({
          id: randomUUID(),
          categoryId: category.id,
          name,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }
    return { created: unique.length, skipped: input.names.length - unique.length, names: unique };
  }

  /** Copy sizes from one category into another. Existing names in the target are skipped. */
  async function copySizes(
    actor: Actor,
    rawInput: unknown,
  ): Promise<{ copied: number; skipped: number }> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = copyProductSizesSchema.parse(rawInput);
    if (input.fromCategoryId === input.toCategoryId) {
      throw badRequest("Choose two different categories.", "INVALID_COPY", { field: "toCategoryId" });
    }
    const from = await findCategory(input.fromCategoryId);
    const to = await findCategory(input.toCategoryId);
    if (!from || !to) throw badRequest("Choose a valid category.", "INVALID_CATEGORY");
    const [sourceSizes, targetSizes] = await Promise.all([
      db
        .select({ name: productSizes.name })
        .from(productSizes)
        .where(eq(productSizes.categoryId, from.id)),
      db
        .select({ name: productSizes.name })
        .from(productSizes)
        .where(eq(productSizes.categoryId, to.id)),
    ]);
    const seen = new Set(targetSizes.map((row) => normalizeName(row.name)));
    const toInsert = sourceSizes.filter((row) => {
      const key = normalizeName(row.name);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const now = new Date();
    if (toInsert.length > 0) {
      await db.insert(productSizes).values(
        toInsert.map((row) => ({
          id: randomUUID(),
          categoryId: to.id,
          name: row.name,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }
    return { copied: toInsert.length, skipped: sourceSizes.length - toInsert.length };
  }

  async function updateSize(actor: Actor, id: string, rawInput: unknown): Promise<ProductSizeDto> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = updateProductSizeSchema.parse(rawInput);
    const [existing] = await db
      .select({ id: productSizes.id, categoryId: productSizes.categoryId, name: productSizes.name })
      .from(productSizes)
      .where(eq(productSizes.id, id))
      .limit(1);
    if (!existing) throw notFound("This size was not found.");
    if (await sizeNameExists(existing.categoryId, input.name, id)) {
      throw conflict("This size already exists for this category.", "OPTION_EXISTS");
    }
    if (existing.name !== input.name) {
      await db
        .update(productSizes)
        .set({ name: input.name, updatedAt: new Date() })
        .where(eq(productSizes.id, id));
    }
    return { ...existing, name: input.name, usage: 0 };
  }

  async function deleteSize(actor: Actor, id: string): Promise<{ deleted: boolean }> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const result = await db.delete(productSizes).where(eq(productSizes.id, id));
    if ((result.rowsAffected ?? 0) === 0) throw notFound("This size was not found.");
    return { deleted: true };
  }

  /** Import categories, colors, and sizes from CSV rows: type, category, name. */
  async function importOptions(actor: Actor, rawInput: unknown): Promise<ImportOptionsResult> {
    assertActiveActor(actor);
    assertAdmin(actor);
    const input = importProductOptionsSchema.parse(rawInput);
    const cells = readCsvCells(input.csv);
    if (cells.length === 0) throw badRequest("The CSV file is empty.", "CSV_INVALID");
    const headers = (cells[0] ?? []).map((header) => header.replace(/^\uFEFF/, "").trim().toLowerCase());
    const typeIndex = headers.indexOf("type");
    const nameIndex = headers.indexOf("name");
    const categoryIndex = headers.indexOf("category");
    if (typeIndex < 0 || nameIndex < 0) {
      throw badRequest("The CSV needs a type column and a name column.", "CSV_INVALID");
    }
    const dataRows = cells.slice(1);
    if (dataRows.length === 0) throw badRequest("The CSV has no rows.", "CSV_INVALID");
    if (dataRows.length > 2000) throw badRequest("Import 2000 rows or fewer at a time.", "CSV_INVALID");

    const optionRows = await db
      .select({ id: productOptions.id, kind: productOptions.kind, name: productOptions.name })
      .from(productOptions);
    const sizeRows = await db
      .select({ id: productSizes.id, categoryId: productSizes.categoryId, name: productSizes.name })
      .from(productSizes);
    const categoryByName = new Map<string, { id: string; name: string }>();
    const existingNames: Record<ProductOptionKind, Map<string, string>> = {
      category: new Map(),
      color: new Map(),
    };
    for (const row of optionRows) {
      existingNames[row.kind].set(normalizeName(row.name), row.id);
      if (row.kind === "category") categoryByName.set(normalizeName(row.name), { id: row.id, name: row.name });
    }
    const sizesByCategory = new Map<string, Set<string>>();
    for (const row of sizeRows) {
      const set = sizesByCategory.get(row.categoryId) ?? new Set<string>();
      set.add(normalizeName(row.name));
      sizesByCategory.set(row.categoryId, set);
    }

    const errors: ImportOptionsError[] = [];
    let categoriesAdded = 0;
    let colorsAdded = 0;
    let sizesAdded = 0;
    let skipped = 0;
    const now = new Date();

    for (let index = 0; index < dataRows.length; index += 1) {
      const line = index + 2;
      const cellsForRow = dataRows[index] ?? [];
      const type = (cellsForRow[typeIndex] ?? "").trim().toLowerCase();
      const rawName = (cellsForRow[nameIndex] ?? "").trim();
      const rawCategory = categoryIndex >= 0 ? (cellsForRow[categoryIndex] ?? "").trim() : "";
      const sizeName = productSizeNameSchema.safeParse(rawName);
      if (type === "size" && !sizeName.success) {
        errors.push({ line, message: sizeName.error.issues[0]?.message ?? "Check the size." });
        continue;
      }
      const parsedName = productOptionNameSchema.safeParse(rawName);
      if (type !== "size" && !parsedName.success) {
        errors.push({ line, message: parsedName.error.issues[0]?.message ?? "Check the name." });
        continue;
      }
      const name = type === "size" ? (sizeName.data ?? rawName) : (parsedName.data ?? rawName);
      const key = normalizeName(name);

      if (type === "category" || type === "color") {
        if (existingNames[type].has(key)) {
          skipped += 1;
          continue;
        }
        const id = randomUUID();
        await db.insert(productOptions).values({ id, kind: type, name, createdAt: now, updatedAt: now });
        existingNames[type].set(key, id);
        if (type === "category") {
          categoryByName.set(key, { id, name });
          categoriesAdded += 1;
        } else {
          colorsAdded += 1;
        }
        continue;
      }

      if (type === "size") {
        if (!rawCategory) {
          errors.push({ line, message: "Size rows need a category." });
          continue;
        }
        const category = categoryByName.get(normalizeName(rawCategory));
        if (!category) {
          errors.push({ line, message: `Category "${rawCategory}" was not found. Add it first or earlier in this file.` });
          continue;
        }
        const set = sizesByCategory.get(category.id) ?? new Set<string>();
        if (set.has(key)) {
          skipped += 1;
          continue;
        }
        await db.insert(productSizes).values({
          id: randomUUID(),
          categoryId: category.id,
          name,
          createdAt: now,
          updatedAt: now,
        });
        set.add(key);
        sizesByCategory.set(category.id, set);
        sizesAdded += 1;
        continue;
      }

      errors.push({ line, message: `Type "${type || "(empty)"}" is not valid. Use category, color, or size.` });
    }

    return { categoriesAdded, colorsAdded, sizesAdded, skipped, errors };
  }

  return {
    listOptions,
    createOption,
    updateOption,
    deleteOption,
    createSize,
    createSizes,
    copySizes,
    updateSize,
    deleteSize,
    importOptions,
  };
}

export type ProductOptionService = ReturnType<typeof createProductOptionService>;
