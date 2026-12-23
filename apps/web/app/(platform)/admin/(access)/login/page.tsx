import { redirect } from "next/navigation";
import { PasswordStep } from "@/components/admin/AccessForms";
import { currentAdmin } from "@/lib/admin-session";

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ reset?: string | string[] }> }) {
  if (await currentAdmin()) redirect("/admin");
  return <PasswordStep justReset={(await searchParams).reset === "1"} />;
}
