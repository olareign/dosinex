import { redirect } from "next/navigation";
import { CodeStep } from "@/components/admin/AccessForms";
import { auth, stepToken } from "@/lib/admin-session";

export default async function AdminCode() {
  const token = await stepToken();
  const step = token ? await auth()?.step(token) : null;
  if (!step) redirect("/admin/login");
  if (step.purpose === "setup") redirect("/admin/setup");
  return <CodeStep />;
}
