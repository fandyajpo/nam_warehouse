import { redirect } from "next/navigation";
import { getSessionActor } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const actor = await getSessionActor();
  if (actor) redirect("/dashboard");
  redirect("/login");
}
