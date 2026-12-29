"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  copyProductSizes,
  createProductOption,
  createProductSizes,
  createProductSize,
  deleteProductOption,
  deleteProductSize,
  fetchProductOptions,
  importProductOptions,
  updateProductOption,
  updateProductSize,
} from "@/features/product-options/api/product-options-api";
import type {
  ImportOptionsResult,
  ProductOptionDto,
  ProductSizeDto,
} from "@/features/product-options/server/product-option-service";
import type { ProductOptionKind } from "@/types/domain";

export const productOptionKeys = {
  all: ["product-options"] as const,
};

export function useProductOptions() {
  return useQuery({
    queryKey: productOptionKeys.all,
    queryFn: fetchProductOptions,
    staleTime: 60_000,
  });
}

export function useCreateProductOption() {
  const queryClient = useQueryClient();
  return useMutation<ProductOptionDto, Error, { kind: ProductOptionKind; name: string }>({
    mutationFn: createProductOption,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useUpdateProductOption() {
  const queryClient = useQueryClient();
  return useMutation<ProductOptionDto, Error, { id: string; name: string }>({
    mutationFn: ({ id, name }) => updateProductOption(id, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useDeleteProductOption() {
  const queryClient = useQueryClient();
  return useMutation<{ deleted: boolean }, Error, string>({
    mutationFn: deleteProductOption,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useCreateProductSize() {
  const queryClient = useQueryClient();
  return useMutation<ProductSizeDto, Error, { categoryId: string; name: string }>({
    mutationFn: createProductSize,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useCreateProductSizes() {
  const queryClient = useQueryClient();
  return useMutation<
    { created: number; skipped: number; names: string[] },
    Error,
    { categoryId: string; names: string[] }
  >({
    mutationFn: createProductSizes,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useCopyProductSizes() {
  const queryClient = useQueryClient();
  return useMutation<{ copied: number; skipped: number }, Error, { fromCategoryId: string; toCategoryId: string }>({
    mutationFn: copyProductSizes,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useUpdateProductSize() {
  const queryClient = useQueryClient();
  return useMutation<ProductSizeDto, Error, { id: string; name: string }>({
    mutationFn: ({ id, name }) => updateProductSize(id, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useDeleteProductSize() {
  const queryClient = useQueryClient();
  return useMutation<{ deleted: boolean }, Error, string>({
    mutationFn: deleteProductSize,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}

export function useImportProductOptions() {
  const queryClient = useQueryClient();
  return useMutation<ImportOptionsResult, Error, string>({
    mutationFn: importProductOptions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: productOptionKeys.all }),
  });
}
