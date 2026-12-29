import type { ProductOptionsDto } from "@/features/product-options/server/product-option-service";

export const PRODUCT_OPTIONS_CSV_HEADERS = ["type", "category", "name"] as const;

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

/** Build an options CSV: one row per category, color, or category size. */
export function buildProductOptionsCsv(options: ProductOptionsDto): string {
  const categoryName = new Map(options.categories.map((category) => [category.id, category.name]));
  const lines = [PRODUCT_OPTIONS_CSV_HEADERS.join(",")];
  for (const category of options.categories) {
    lines.push(["category", "", category.name].map(csvCell).join(","));
  }
  for (const color of options.colors) {
    lines.push(["color", "", color.name].map(csvCell).join(","));
  }
  for (const size of options.sizes) {
    lines.push(["size", categoryName.get(size.categoryId) ?? "", size.name].map(csvCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function downloadCsvText(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
