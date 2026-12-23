import { ADMIN_ROLE_LABELS } from "@dosinex/shared";
import { ChangePassword } from "@/components/admin/ChangePassword";
import { requireAdmin } from "@/lib/admin-session";

export default async function AccountPage() {
  const admin = await requireAdmin();
  return (
    <>
      <div className="ad-head">
        <h1>Your account</h1>
        <p>Who you are signed in as, and your password.</p>
      </div>
      <div className="ad-account">
        <section className="ad-card">
          <h2>Details</h2>
          <dl className="ad-facts">
            <div>
              <dt>Name</dt>
              <dd>{admin.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{admin.email}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{ADMIN_ROLE_LABELS[admin.role]}</dd>
            </div>
            <div>
              <dt>Two-step sign-in</dt>
              <dd>{admin.twoStep ? "On" : "Off"}</dd>
            </div>
          </dl>
        </section>
        <section className="ad-card">
          <h2>Change password</h2>
          <ChangePassword email={admin.email} />
        </section>
      </div>
    </>
  );
}
