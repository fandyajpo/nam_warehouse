import type { Metadata } from "next";
import { requirePageActor } from "@/lib/auth/session";
import { ProductOptionsManager } from "@/features/product-options/components/product-options-manager";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = { title: "Product Options" };
export default async function ProductOptionsPage() {
  await requirePageActor(["ADMIN", "SUPER_ADMIN"]);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Product Options"
        description="Manage the categories, colors, and category sizes that employees pick on the receiving form. Only administrators can change these lists."
      />
      <ProductOptionsManager />
    </div>
  );
}
