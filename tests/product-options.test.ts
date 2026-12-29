import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asActor,
  captureAppError,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createProductOptionService } from "@/features/product-options/server/product-option-service";
import type { ProductOptionService } from "@/features/product-options/server/product-option-service";

let ctx: TestContext;
let service: ProductOptionService;
let admin: SeededUser;
let employee: SeededUser;

beforeAll(async () => {
  ctx = await createTestContext();
  service = createProductOptionService({ db: ctx.db });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  employee = await seedUser(ctx.db, { name: "Ayu Employee", email: "ayu@example.com", role: "EMPLOYEE" });
});

afterAll(async () => {
  await ctx.close();
});

describe("product options", () => {
  it("seeds the default categories and colors and lets every active user read them", async () => {
    const options = await service.listOptions(asActor(employee));
    expect(options.categories.map((option) => option.name)).toContain("SANDAL");
    expect(options.categories.map((option) => option.name)).toContain("BAG");
    expect(options.categories.map((option) => option.name)).toContain("HANDBAG");
    expect(options.colors.map((option) => option.name)).toContain("BROWN");
    expect(options.categories.every((option) => option.kind === "category")).toBe(true);
    expect(options.colors.every((option) => option.kind === "color")).toBe(true);

    expect(options.sizes.length).toBeGreaterThan(0);
    expect(options.categories.every((option) => options.sizes.some((size) => size.categoryId === option.id))).toBe(
      true,
    );

    const inactive = await captureAppError(service.listOptions({ ...asActor(employee), isActive: false }));
    expect(inactive).toMatchObject({ status: 403 });
  });

  it("lets an admin manage sizes per category and removes them with the category", async () => {
    const category = await service.createOption(asActor(admin), { kind: "category", name: "BOOTS" });
    const size = await service.createSize(asActor(admin), { categoryId: category.id, name: "EU 42" });
    expect(size).toMatchObject({ categoryId: category.id, name: "EU 42" });

    const other = await service.createOption(asActor(admin), { kind: "category", name: "CAPS" });
    // The same size name can exist under a different category.
    await expect(
      service.createSize(asActor(admin), { categoryId: other.id, name: "EU 42" }),
    ).resolves.toMatchObject({ name: "EU 42" });
    expect(
      await captureAppError(service.createSize(asActor(admin), { categoryId: category.id, name: "eu 42" })),
    ).toMatchObject({ status: 409, code: "OPTION_EXISTS" });
    await expect(
      service.createSize(asActor(admin), { categoryId: other.id, name: "X".repeat(41) }),
    ).rejects.toThrow();
    // Single-letter sizes such as S, M, L are valid.
    await expect(
      service.createSize(asActor(admin), { categoryId: other.id, name: "S" }),
    ).resolves.toMatchObject({ name: "S" });
    expect(
      await captureAppError(service.createSize(asActor(admin), { categoryId: "missing", name: "XL" })),
    ).toMatchObject({ status: 400, code: "INVALID_CATEGORY" });

    const renamed = await service.updateSize(asActor(admin), size.id, { name: "EU 43" });
    expect(renamed.name).toBe("EU 43");
    const listed = await service.listOptions(asActor(employee));
    expect(
      listed.sizes.filter((item) => item.categoryId === category.id).map((item) => item.name),
    ).toEqual(["EU 43"]);

    expect(await captureAppError(service.updateSize(asActor(employee), size.id, { name: "EU 44" }))).toMatchObject({
      status: 403,
    });
    expect(await captureAppError(service.deleteSize(asActor(employee), size.id))).toMatchObject({ status: 403 });

    await service.deleteOption(asActor(admin), category.id);
    const afterDelete = await service.listOptions(asActor(employee));
    expect(afterDelete.sizes.some((item) => item.categoryId === category.id)).toBe(false);
    expect(await captureAppError(service.deleteSize(asActor(admin), size.id))).toMatchObject({ status: 404 });

    await service.deleteOption(asActor(admin), other.id);
  });

  it("supports bulk add, copy sizes, and counts usage", async () => {
    const source = await service.createOption(asActor(admin), { kind: "category", name: "JACKETS" });
    const target = await service.createOption(asActor(admin), { kind: "category", name: "COATS" });

    const bulk = await service.createSizes(asActor(admin), {
      categoryId: source.id,
      names: ["S", "M", "L", "m"],
    });
    expect(bulk.created).toBe(3);
    expect(bulk.skipped).toBe(1);

    const copied = await service.copySizes(asActor(admin), {
      fromCategoryId: source.id,
      toCategoryId: target.id,
    });
    expect(copied).toEqual({ copied: 3, skipped: 0 });
    const recopied = await service.copySizes(asActor(admin), {
      fromCategoryId: source.id,
      toCategoryId: target.id,
    });
    expect(recopied).toEqual({ copied: 0, skipped: 3 });

    // Seed one record so usage counts and last-used values are visible.
    const employeeActor = asActor(employee);
    const { createQcService } = await import("@/features/qc/server/qc-service");
    const qcService = createQcService({ db: ctx.db });
    await qcService.createRecord(employeeActor, {
      receivingDate: "2026-12-29",
      supplier: "Supplier A",
      product: "Product A",
      category: "JACKETS",
      color: "BLACK",
      size: "M",
      totalReceived: 10,
      receivedBy: "Rina",
      summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
      checks: [],
    });

    const options = await service.listOptions(employeeActor);
    expect(options.categories.find((item) => item.id === source.id)?.usage).toBe(1);
    expect(options.colors.find((item) => item.name === "BLACK")?.usage).toBe(1);
    expect(
      options.sizes.find((item) => item.categoryId === source.id && item.name === "M")?.usage,
    ).toBe(1);
    expect(
      options.sizes.find((item) => item.categoryId === source.id && item.name === "S")?.usage,
    ).toBe(0);
    expect(options.lastUsed).toEqual({ category: "JACKETS", color: "BLACK", size: "M" });
  });

  it("imports options from CSV and reports bad rows", async () => {
    const result = await service.importOptions(asActor(admin), {
      csv: [
        "type,category,name",
        "category,,WALLETS",
        "category,,WALLETS",
        "color,,ORANGE",
        "size,WALLETS,CARD HOLDER",
        "size,UNKNOWN,XL",
        `size,WALLETS,${'X'.repeat(41)}`,
        "bogus,,THING",
      ].join("\n"),
    });
    expect(result.categoriesAdded).toBe(1);
    expect(result.colorsAdded).toBe(1);
    expect(result.sizesAdded).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.errors.map((error) => error.line)).toEqual([6, 7, 8]);

    const options = await service.listOptions(asActor(employee));
    const wallets = options.categories.find((item) => item.name === "WALLETS");
    expect(wallets).toBeDefined();
    expect(
      options.sizes.some((item) => item.categoryId === wallets?.id && item.name === "CARD HOLDER"),
    ).toBe(true);
    expect(await captureAppError(service.importOptions(asActor(employee), { csv: "type,name\ncategory,X" }))).toMatchObject({
      status: 403,
    });
  });

  it("lets an admin create, rename and delete an option", async () => {
    const created = await service.createOption(asActor(admin), { kind: "category", name: "CLUTCH" });
    expect(created).toMatchObject({ kind: "category", name: "CLUTCH" });

    let options = await service.listOptions(asActor(employee));
    expect(options.categories.map((option) => option.name)).toContain("CLUTCH");

    const renamed = await service.updateOption(asActor(admin), created.id, { name: "POUCH" });
    expect(renamed.name).toBe("POUCH");
    options = await service.listOptions(asActor(employee));
    expect(options.categories.map((option) => option.name)).toContain("POUCH");
    expect(options.categories.map((option) => option.name)).not.toContain("CLUTCH");

    const color = await service.createOption(asActor(admin), { kind: "color", name: "NAVY" });
    expect(color.kind).toBe("color");

    const deleted = await service.deleteOption(asActor(admin), created.id);
    expect(deleted).toEqual({ deleted: true });
    options = await service.listOptions(asActor(employee));
    expect(options.categories.map((option) => option.name)).not.toContain("POUCH");

    expect(await captureAppError(service.deleteOption(asActor(admin), created.id))).toMatchObject({
      status: 404,
    });
  });

  it("rejects duplicates and invalid names", async () => {
    const created = await service.createOption(asActor(admin), { kind: "category", name: "LUGGAGE" });
    expect(
      await captureAppError(service.createOption(asActor(admin), { kind: "category", name: "luggage" })),
    ).toMatchObject({ status: 409, code: "OPTION_EXISTS" });

    const other = await service.createOption(asActor(admin), { kind: "category", name: "TRAVEL" });
    expect(
      await captureAppError(service.updateOption(asActor(admin), other.id, { name: "LUGGAGE" })),
    ).toMatchObject({ status: 409, code: "OPTION_EXISTS" });

    // The same name can exist in the other list.
    await expect(
      service.createOption(asActor(admin), { kind: "color", name: "LUGGAGE" }),
    ).resolves.toMatchObject({ kind: "color", name: "LUGGAGE" });

    await expect(service.createOption(asActor(admin), { kind: "category", name: "X" })).rejects.toThrow();
    await expect(
      service.createOption(asActor(admin), { kind: "size", name: "XL" }),
    ).rejects.toThrow();
    expect(created.id).toBeTruthy();
  });

  it("blocks employees and inactive admins from changing the lists", async () => {
    const payload = { kind: "color", name: "PURPLE" };
    for (const actor of [asActor(employee), { ...asActor(admin), isActive: false }]) {
      expect(await captureAppError(service.createOption(actor, payload))).toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    }

    const existing = (await service.listOptions(asActor(admin))).categories[0];
    expect(existing).toBeDefined();
    expect(
      await captureAppError(service.updateOption(asActor(employee), existing?.id ?? "", { name: "HACK" })),
    ).toMatchObject({ status: 403 });
    expect(
      await captureAppError(service.deleteOption(asActor(employee), existing?.id ?? "")),
    ).toMatchObject({ status: 403 });
  });
});
