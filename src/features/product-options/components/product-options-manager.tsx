"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Check, Copy, Download, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import type {
  ProductOptionDto,
  ProductSizeDto,
} from "@/features/product-options/server/product-option-service";
import {
  useCopyProductSizes,
  useCreateProductOption,
  useCreateProductSizes,
  useCreateProductSize,
  useDeleteProductOption,
  useDeleteProductSize,
  useImportProductOptions,
  useProductOptions,
  useUpdateProductOption,
  useUpdateProductSize,
} from "@/features/product-options/hooks/use-product-options";
import { buildProductOptionsCsv, downloadCsvText } from "@/features/product-options/csv";
import { getApiErrorMessage } from "@/lib/api/client";
import type { ProductOptionKind } from "@/types/domain";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

function UsageText({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="shrink-0 rounded-[3px] border border-line bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-muted">
      {count} record{count === 1 ? "" : "s"}
    </span>
  );
}

function OptionSection({
  kind,
  title,
  description,
  options,
}: {
  kind: ProductOptionKind;
  title: string;
  description: string;
  options: ProductOptionDto[];
}) {
  const createOption = useCreateProductOption();
  const updateOption = useUpdateProductOption();
  const deleteOption = useDeleteProductOption();
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const pending = createOption.isPending || updateOption.isPending || deleteOption.isPending;

  async function addOption() {
    const name = newName.trim();
    if (name.length < 2) {
      toast.error("Enter at least 2 characters.");
      return;
    }
    try {
      await createOption.mutateAsync({ kind, name });
      setNewName("");
      toast.success(`${name} added.`);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function saveEdit(id: string) {
    const name = editName.trim();
    if (name.length < 2) {
      toast.error("Enter at least 2 characters.");
      return;
    }
    try {
      await updateOption.mutateAsync({ id, name });
      setEditingId(null);
      toast.success("Option renamed.");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function removeOption(option: ProductOptionDto) {
    if (option.usage > 0) {
      const ok = window.confirm(
        `${option.name} is used in ${option.usage} record${option.usage === 1 ? "" : "s"}. Saved records keep the value. Remove it anyway?`,
      );
      if (!ok) return;
    }
    try {
      await deleteOption.mutateAsync(option.id);
      toast.success(`${option.name} removed.`);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void addOption();
          }}
          className="flex gap-2"
        >
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder={`New ${kind}`}
            maxLength={40}
            aria-label={`New ${kind}`}
            className="h-9 text-[13px]"
          />
          <Button
            type="submit"
            size="sm"
            className="h-9 shrink-0"
            disabled={pending || newName.trim().length < 2}
          >
            <Plus />
            Add
          </Button>
        </form>

        {options.length === 0 ? (
          <p className="text-sm text-muted">No options found.</p>
        ) : (
          <ul className="divide-y divide-line rounded-[5px] border border-line bg-white">
            {options.map((option) => (
              <li key={option.id} className="flex items-center gap-1.5 px-3 py-2">
                {editingId === option.id ? (
                  <>
                    <Input
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      maxLength={40}
                      aria-label={`Rename ${option.name}`}
                      className="h-8 text-[13px]"
                      autoFocus
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => void saveEdit(option.id)}
                      disabled={pending}
                      aria-label={`Save ${option.name}`}
                    >
                      <Check />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                      disabled={pending}
                      aria-label="Cancel rename"
                    >
                      <X />
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                      {option.name}
                    </span>
                    <UsageText count={option.usage} />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(option.id);
                        setEditName(option.name);
                      }}
                      disabled={pending}
                      aria-label={`Edit ${option.name}`}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-reject hover:bg-reject-soft"
                      onClick={() => void removeOption(option)}
                      disabled={pending}
                      aria-label={`Delete ${option.name}`}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SizeSection({
  categories,
  sizes,
}: {
  categories: ProductOptionDto[];
  sizes: ProductSizeDto[];
}) {
  const createSize = useCreateProductSize();
  const createSizes = useCreateProductSizes();
  const copySizes = useCopyProductSizes();
  const updateSize = useUpdateProductSize();
  const deleteSize = useDeleteProductSize();
  const [categoryId, setCategoryId] = useState("");
  const [newName, setNewName] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const pending =
    createSize.isPending ||
    createSizes.isPending ||
    copySizes.isPending ||
    updateSize.isPending ||
    deleteSize.isPending;

  const selectedCategoryId =
    categoryId && categories.some((category) => category.id === categoryId)
      ? categoryId
      : (categories[0]?.id ?? "");
  const categorySizes = useMemo(
    () => sizes.filter((size) => size.categoryId === selectedCategoryId),
    [sizes, selectedCategoryId],
  );

  async function addSize() {
    if (!selectedCategoryId) {
      toast.error("Add a category first.");
      return;
    }
    const name = newName.trim();
    if (name.length < 1) {
      toast.error("Enter a size.");
      return;
    }
    try {
      await createSize.mutateAsync({ categoryId: selectedCategoryId, name });
      setNewName("");
      toast.success(`${name} added.`);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function addManySizes() {
    if (!selectedCategoryId) {
      toast.error("Add a category first.");
      return;
    }
    const names = bulkText
      .split(/[\n,;]+/)
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    if (names.length === 0) {
      toast.error("Enter at least one size.");
      return;
    }
    if (names.some((name) => name.length < 1 || name.length > 40)) {
      toast.error("Each size needs 1 to 40 characters.");
      return;
    }
    try {
      const result = await createSizes.mutateAsync({ categoryId: selectedCategoryId, names });
      setBulkText("");
      toast.success(
        `${result.created} size${result.created === 1 ? "" : "s"} added.${result.skipped > 0 ? ` ${result.skipped} already existed.` : ""}`,
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function copyFromCategory() {
    if (!selectedCategoryId || !copyFrom) {
      toast.error("Choose the category to copy from.");
      return;
    }
    try {
      const result = await copySizes.mutateAsync({
        fromCategoryId: copyFrom,
        toCategoryId: selectedCategoryId,
      });
      setCopyFrom("");
      toast.success(
        `${result.copied} size${result.copied === 1 ? "" : "s"} copied.${result.skipped > 0 ? ` ${result.skipped} already existed.` : ""}`,
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function saveEdit(id: string) {
    const name = editName.trim();
    if (name.length < 1) {
      toast.error("Enter a size.");
      return;
    }
    try {
      await updateSize.mutateAsync({ id, name });
      setEditingId(null);
      toast.success("Size renamed.");
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function removeSize(size: ProductSizeDto) {
    if (size.usage > 0) {
      const ok = window.confirm(
        `${size.name} is used in ${size.usage} record${size.usage === 1 ? "" : "s"}. Saved records keep the value. Remove it anyway?`,
      );
      if (!ok) return;
    }
    try {
      await deleteSize.mutateAsync(size.id);
      toast.success(`${size.name} removed.`);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  const copyOptions = categories.filter((category) => category.id !== selectedCategoryId);

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Sizes</CardTitle>
        <CardDescription>
          Size choices for each category. Employees see only the sizes of the category they pick on the
          receiving form. Existing records keep their saved size when you rename or remove one.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {categories.length === 0 ? (
          <p className="text-sm text-muted">Add a category first, then add its sizes.</p>
        ) : (
          <>
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="sizeCategory" className="text-xs font-semibold text-ink">
                Category
              </Label>
              <Select
                value={selectedCategoryId}
                onValueChange={(value) => {
                  setCategoryId(value);
                  setEditingId(null);
                  setNewName("");
                  setBulkText("");
                  setCopyFrom("");
                }}
              >
                <SelectTrigger id="sizeCategory">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void addSize();
                }}
                className="space-y-1.5"
              >
                <Label htmlFor="newSize" className="text-xs font-semibold text-ink">
                  Add one size
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="newSize"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="e.g. M"
                    maxLength={40}
                    className="h-9 text-[13px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9 shrink-0"
                    disabled={pending || newName.trim().length < 1}
                  >
                    <Plus />
                    Add
                  </Button>
                </div>
              </form>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void addManySizes();
                }}
                className="space-y-1.5"
              >
                <Label htmlFor="bulkSizes" className="text-xs font-semibold text-ink">
                  Add many sizes (comma or new line)
                </Label>
                <div className="flex gap-2">
                  <Textarea
                    id="bulkSizes"
                    value={bulkText}
                    onChange={(event) => setBulkText(event.target.value)}
                    placeholder="XS, S, M, L, XL"
                    rows={2}
                    className="min-h-9 font-mono text-[12px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9 shrink-0"
                    disabled={pending || bulkText.trim().length === 0}
                  >
                    <Plus />
                    Add all
                  </Button>
                </div>
              </form>
            </div>

            {copyOptions.length > 0 ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-48 space-y-1.5">
                  <Label htmlFor="copySizesFrom" className="text-xs font-semibold text-ink">
                    Copy sizes from
                  </Label>
                  <Select value={copyFrom} onValueChange={setCopyFrom}>
                    <SelectTrigger id="copySizesFrom" className="h-9">
                      <SelectValue placeholder="Pick a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {copyOptions.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9"
                  onClick={() => void copyFromCategory()}
                  disabled={pending || !copyFrom}
                >
                  <Copy />
                  Copy sizes
                </Button>
              </div>
            ) : null}

            {categorySizes.length === 0 ? (
              <p className="text-sm text-muted">No sizes for this category yet. Add one above.</p>
            ) : (
              <ul className="divide-y divide-line rounded-[5px] border border-line bg-white">
                {categorySizes.map((size) => (
                  <li key={size.id} className="flex items-center gap-1.5 px-3 py-2">
                    {editingId === size.id ? (
                      <>
                        <Input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={40}
                          aria-label={`Rename ${size.name}`}
                          className="h-8 text-[13px]"
                          autoFocus
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => void saveEdit(size.id)}
                          disabled={pending}
                          aria-label={`Save ${size.name}`}
                        >
                          <Check />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => setEditingId(null)}
                          disabled={pending}
                          aria-label="Cancel rename"
                        >
                          <X />
                        </Button>
                      </>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                          {size.name}
                        </span>
                        <UsageText count={size.usage} />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setEditingId(size.id);
                            setEditName(size.name);
                          }}
                          disabled={pending}
                          aria-label={`Edit ${size.name}`}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="text-reject hover:bg-reject-soft"
                          onClick={() => void removeSize(size)}
                          disabled={pending}
                          aria-label={`Delete ${size.name}`}
                        >
                          <Trash2 />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductOptionsManager() {
  const query = useProductOptions();
  const importOptions = useImportProductOptions();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState("");

  const queryText = search.trim().toLowerCase();
  const data = query.data;

  const filtered = useMemo(() => {
    if (!data) return { categories: [], colors: [], sizes: [] };
    if (!queryText) return { categories: data.categories, colors: data.colors, sizes: data.sizes };
    const categoryNameById = new Map(
      data.categories.map((category) => [category.id, category.name.toLowerCase()]),
    );
    const matchedCategoryIds = new Set(
      data.categories
        .filter((category) => category.name.toLowerCase().includes(queryText))
        .map((category) => category.id),
    );
    const sizes = data.sizes.filter(
      (size) =>
        size.name.toLowerCase().includes(queryText) ||
        matchedCategoryIds.has(size.categoryId) ||
        (categoryNameById.get(size.categoryId) ?? "").includes(queryText),
    );
    const sizeCategoryIds = new Set(sizes.map((size) => size.categoryId));
    return {
      categories: data.categories.filter(
        (category) =>
          category.name.toLowerCase().includes(queryText) || sizeCategoryIds.has(category.id),
      ),
      colors: data.colors.filter((color) => color.name.toLowerCase().includes(queryText)),
      sizes,
    };
  }, [data, queryText]);

  if (query.isPending) {
    return <p className="text-sm text-muted">Loading options…</p>;
  }
  if (query.isError) {
    return (
      <Alert variant="error">
        <span>{getApiErrorMessage(query.error)}</span>
      </Alert>
    );
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 200_000) {
      toast.error("The file is larger than 200 KB.");
      return;
    }
    try {
      const text = await file.text();
      const result = await importOptions.mutateAsync(text);
      const added = result.categoriesAdded + result.colorsAdded + result.sizesAdded;
      if (result.errors.length > 0) {
        toast.warning(
          `${added} added, ${result.skipped} skipped, ${result.errors.length} row${result.errors.length === 1 ? "" : "s"} failed. First error on line ${result.errors[0]?.line}: ${result.errors[0]?.message}`,
        );
      } else {
        toast.success(`${added} added. ${result.skipped} skipped as duplicates.`);
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search options…"
            aria-label="Search options"
            className="h-9 pl-8 text-[13px]"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() => {
            if (!data) return;
            downloadCsvText("qcms-product-options.csv", buildProductOptionsCsv(data));
          }}
        >
          <Download />
          Export CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9"
          disabled={importOptions.isPending}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload />
          {importOptions.isPending ? "Importing…" : "Import CSV"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => void handleImportFile(event)}
        />
        <p className="w-full text-[11px] text-muted">
          Import CSV columns: type (category, color, size), category (for size rows), name.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <OptionSection
          kind="category"
          title="Categories"
          description="Choices in the Category dropdown. Existing records keep their saved value when you rename or remove one."
          options={filtered.categories}
        />
        <OptionSection
          kind="color"
          title="Colors"
          description="Choices in the Color dropdown. Existing records keep their saved value when you rename or remove one."
          options={filtered.colors}
        />
        <SizeSection categories={filtered.categories} sizes={filtered.sizes} />
      </div>
    </div>
  );
}
