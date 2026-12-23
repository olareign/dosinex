import { ADMIN_ROLE_LABELS } from "@dosinex/shared";
import { ChoosePassword } from "@/components/admin/AccessForms";
import { auth } from "@/lib/admin-session";

/** Opening the link changes nothing, so an email scanner cannot use it up: the button does. */
export default async function AdminInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const found = typeof token === "string" && token.length <= 200 ? await auth()?.peek(token, "invite") : null;
  return (
    <ChoosePassword
      kind="invite"
      token={typeof token === "string" ? token : ""}
      who={found ? { email: found.email, role: ADMIN_ROLE_LABELS[found.role] } : null}
    />
  );
}
