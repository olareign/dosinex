import { ADMIN_ROLE_LABELS } from "@dosinex/shared";
import { ChoosePassword } from "@/components/admin/AccessForms";
import { auth } from "@/lib/admin-session";

/** Opening the link changes nothing, so an email scanner cannot use it up: the button does. */
export default async function AdminResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const found = typeof token === "string" && token.length <= 200 ? await auth()?.peek(token, "reset") : null;
  return (
    <ChoosePassword
      kind="reset"
      token={typeof token === "string" ? token : ""}
      who={found ? { email: found.email, role: ADMIN_ROLE_LABELS[found.role] } : null}
    />
  );
}
