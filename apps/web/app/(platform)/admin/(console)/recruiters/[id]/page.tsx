import { can } from "@dosinex/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setRecruiterSuspendedAction, signOutRecruiterAction } from "@/app/(platform)/admin/actions";
import { Meta } from "@/components/admin/Meta";
import { ActionButton } from "@/components/admin/ActionButton";
import { AssessmentTag, PaymentTag, RecruiterTag } from "@/components/admin/badges";
import { DeleteRecruiter, GiveDays } from "@/components/admin/RecruiterControls";
import { LocalTime } from "@/components/cms/LocalTime";
import { STAGE_LABEL, STAGES } from "@/content/assessments";
import { formatNaira, PRODUCTS } from "@/content/billing";
import { getRecruiterDetail } from "@/lib/admin-hiring";
import { requireAdmin } from "@/lib/admin-session";

export const metadata = { title: "Recruiter" };

export default async function AdminRecruiter({ params }: { params: Promise<{ id: string }> }) {
  const { role } = await requireAdmin("recruiters.view");
  const { id } = await params;
  if (!/^[0-9a-f]{20}$/.test(id)) notFound();
  const detail = await getRecruiterDetail(id);
  if (!detail) notFound();
  const { recruiter: r, roles, assessments, payments } = detail;
  const suspended = r.status === "suspended";

  return (
    <>
      <Link href="/admin/recruiters" className="ad-back">
        <ArrowLeft size={15} aria-hidden="true" /> All recruiters
      </Link>
      <header className="ad-head ad-head--row">
        <div>
          <h1>{r.name}</h1>
          <p>
            <Meta items={[r.company, r.email]} />
          </p>
        </div>
        <div className="ad-badges">
          <RecruiterTag status={r.status} />
        </div>
      </header>

      <div className="ad-grid">
        <section className="ad-card" aria-labelledby="acct-title">
          <h2 id="acct-title">Account</h2>
          <dl className="ad-facts">
            <div>
              <dt>Joined</dt>
              <dd>
                <LocalTime iso={r.createdAt} format="datetime" />
              </dd>
            </div>
            <div>
              <dt>Free access until</dt>
              <dd>
                <LocalTime iso={r.trialUntil} format="datetime" />
              </dd>
            </div>
            <div>
              <dt>Paid until</dt>
              <dd>{r.paidUntil ? <LocalTime iso={r.paidUntil} format="datetime" /> : "Never paid"}</dd>
            </div>
            <div>
              <dt>People invited</dt>
              <dd>{r.invited}</dd>
            </div>
          </dl>
          {can(role, "users.plan") && (
            <div className="ad-block">
              <h3>Free days</h3>
              <GiveDays id={r.id} name={r.name} />
            </div>
          )}
          <div className="ad-block ad-inline">
            {can(role, "users.signout") && (
              <ActionButton
                label="Sign out everywhere"
                pendingLabel="Signing out…"
                action={signOutRecruiterAction}
                args={[r.id]}
                confirm={{
                  title: `Sign ${r.name} out everywhere?`,
                  body: "Every device they are signed in on is signed out at its next request. They can sign in again with their password.",
                  confirmLabel: "Sign out everywhere",
                }}
              />
            )}
            {can(role, "recruiters.suspend") && (
              <ActionButton
                label={suspended ? "Restore recruiter" : "Suspend recruiter"}
                pendingLabel={suspended ? "Restoring…" : "Suspending…"}
                danger={!suspended}
                action={setRecruiterSuspendedAction}
                args={[r.id, !suspended]}
                confirm={
                  suspended
                    ? undefined
                    : {
                        title: `Suspend ${r.name}?`,
                        body: "They can't search, message, or open their roles and assessments until you restore them. Nothing is deleted. Assessments already sent stay open unless you close them.",
                        confirmLabel: "Suspend",
                      }
                }
              />
            )}
          </div>
        </section>

        {can(role, "payments.view") && (
          <section className="ad-card" aria-labelledby="pay-title">
            <h2 id="pay-title">Payments</h2>
            {payments.length === 0 ? (
              <p className="ad-none">No payments yet.</p>
            ) : (
              <ul className="ad-rows">
                {payments.map((p) => (
                  <li key={p.reference}>
                    <span>
                      <b>{formatNaira(p.amountKobo)}</b>
                      <small>
                        <Meta
                          items={[PRODUCTS[p.product].name, <LocalTime key="at" iso={p.createdAt} format="date" />]}
                        />
                      </small>
                    </span>
                    <PaymentTag status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <section className="ad-card" aria-labelledby="roles-title">
          <h2 id="roles-title">Roles</h2>
          {roles.length === 0 ? (
            <p className="ad-none">No roles yet.</p>
          ) : (
            <ul className="ad-rows">
              {roles.map((x) => (
                <li key={x.id}>
                  <span>
                    <b>{x.title}</b>
                    <small>
                      {[
                        x.closedAt ? "Closed" : "Open",
                        x.place,
                        ...STAGES.flatMap((s) =>
                          x.stages[s] ? [`${x.stages[s]} ${STAGE_LABEL[s].toLowerCase()}`] : [],
                        ),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </small>
                  </span>
                  <span>
                    {x.people} {x.people === 1 ? "person" : "people"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-card" aria-labelledby="as-title">
          <h2 id="as-title">Assessments</h2>
          {assessments.rows.length === 0 ? (
            <p className="ad-none">No assessments yet.</p>
          ) : (
            <ul className="ad-rows">
              {assessments.rows.map((a) => (
                <li key={a.id}>
                  <span>
                    {can(role, "assessments.view") ? (
                      <Link href={`/admin/assessments/${a.id}`} className="ad-name">
                        {a.title}
                      </Link>
                    ) : (
                      <b>{a.title}</b>
                    )}
                    <small>
                      <Meta items={[a.roleTitle, `${a.submitted} of ${a.invited} submitted`]} />
                    </small>
                  </span>
                  <AssessmentTag status={a.status} />
                </li>
              ))}
            </ul>
          )}
          {assessments.total > assessments.rows.length && (
            <p className="ad-hint">Showing the newest 50 of {assessments.total}.</p>
          )}
        </section>
      </div>

      {can(role, "users.delete") && (
        <section className="ad-card ad-danger" aria-labelledby="danger-title">
          <h2 id="danger-title">Delete this recruiter</h2>
          <p className="ad-hint">
            Removes the account, its roles, saved people, assessments and every answer candidates gave. Payment records
            are kept. It cannot be undone.
          </p>
          <DeleteRecruiter id={r.id} name={r.name} />
        </section>
      )}
    </>
  );
}
