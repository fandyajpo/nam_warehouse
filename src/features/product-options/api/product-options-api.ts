import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";
import type {
  ImportOptionsResult,
  ProductOptionDto,
  ProductOptionsDto,
  ProductSizeDto,
} from "@/features/product-options/server/product-option-service";
import type { ProductOptionKind } from "@/types/domain";

export function fetchProductOptions(): Promise<ProductOptionsDto> {
  return apiGet<ProductOptionsDto>("/api/product-options");
}

export function createProductOption(input: {
  kind: ProductOptionKind;
  name: string;
}): Promise<ProductOptionDto> {
  return apiPost<ProductOptionDto>("/api/product-options", input);
}

export function updateProductOption(id: string, name: string): Promise<ProductOptionDto> {
  return apiPatch<ProductOptionDto>(`/api/product-options/${id}`, { name });
}

export function deleteProductOption(id: string): Promise<{ deleted: boolean }> {
  return apiDelete<{ deleted: boolean }>(`/api/product-options/${id}`);
}

export function createProductSize(input: { categoryId: string; name: string }): Promise<ProductSizeDto> {
  return apiPost<ProductSizeDto>("/api/product-sizes", input);
}

export function updateProductSize(id: string, name: string): Promise<ProductSizeDto> {
  return apiPatch<ProductSizeDto>(`/api/product-sizes/${id}`, { name });
}

export function deleteProductSize(id: string): Promise<{ deleted: boolean }> {
  return apiDelete<{ deleted: boolean }>(`/api/product-sizes/${id}`);
}

export function createProductSizes(input: {
  categoryId: string;
  names: string[];
}): Promise<{ created: number; skipped: number; names: string[] }> {
  return apiPost<{ created: number; skipped: number; names: string[] }>("/api/product-sizes/bulk", input);
}

export function copyProductSizes(input: {
  fromCategoryId: string;
  toCategoryId: string;
}): Promise<{ copied: number; skipped: number }> {
  return apiPost<{ copied: number; skipped: number }>("/api/product-sizes/copy", input);
}

export function importProductOptions(csv: string): Promise<ImportOptionsResult> {
  return apiPost<ImportOptionsResult>("/api/product-options/import", { csv });
}
