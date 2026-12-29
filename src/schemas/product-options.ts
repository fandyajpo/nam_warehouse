import { z } from "zod";
import { PRODUCT_OPTION_KINDS } from "@/types/domain";

export const productOptionKindSchema = z.enum(PRODUCT_OPTION_KINDS, {
  error: "Choose category or color.",
});

export const productOptionNameSchema = z
  .string()
  .trim()
  .min(2, "Enter at least 2 characters.")
  .max(40, "Use 40 characters or fewer.");

/** Size names can be short, for example S, M, or L. */
export const productSizeNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a size.")
  .max(40, "Use 40 characters or fewer.");

export const createProductOptionSchema = z.object({
  kind: productOptionKindSchema,
  name: productOptionNameSchema,
});

export const updateProductOptionSchema = z.object({
  name: productOptionNameSchema,
});

export const createProductSizeSchema = z.object({
  categoryId: z.string().trim().min(1, "Choose a category."),
  name: productSizeNameSchema,
});

export const updateProductSizeSchema = z.object({
  name: productSizeNameSchema,
});

export const createProductSizesSchema = z.object({
  categoryId: z.string().trim().min(1, "Choose a category."),
  names: z
    .array(productSizeNameSchema)
    .min(1, "Enter at least one size.")
    .max(100, "Add 100 sizes or fewer at a time."),
});

export const copyProductSizesSchema = z.object({
  fromCategoryId: z.string().trim().min(1, "Choose the category to copy from."),
  toCategoryId: z.string().trim().min(1, "Choose the category to copy to."),
});

export const importProductOptionsSchema = z.object({
  csv: z
    .string()
    .trim()
    .min(1, "Choose a CSV file or paste CSV text.")
    .max(200_000, "The CSV file is too large."),
});

export type CreateProductOptionInput = z.input<typeof createProductOptionSchema>;
export type CreateProductOptionParsed = z.output<typeof createProductOptionSchema>;
export type UpdateProductOptionInput = z.input<typeof updateProductOptionSchema>;
export type UpdateProductOptionParsed = z.output<typeof updateProductOptionSchema>;
export type CreateProductSizeInput = z.input<typeof createProductSizeSchema>;
export type UpdateProductSizeInput = z.input<typeof updateProductSizeSchema>;
export type CreateProductSizesInput = z.input<typeof createProductSizesSchema>;
export type CopyProductSizesInput = z.input<typeof copyProductSizesSchema>;
