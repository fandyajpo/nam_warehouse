import type { Metadata } from "next";
import { requirePageActor } from "@/lib/auth/session";
import { UsersManagement } from "@/features/users/components/users-management";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const actor = await requirePageActor(["SUPER_ADMIN"]);
  return <UsersManagement actor={actor} />;
}
