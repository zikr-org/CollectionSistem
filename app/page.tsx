import { redirect } from "next/navigation";
import { requireUser } from "@/server/lib/auth";

export default async function HomePage() {
  try {
    await requireUser();
  } catch {
    redirect("/login");
  }

  redirect("/dashboard");
}
