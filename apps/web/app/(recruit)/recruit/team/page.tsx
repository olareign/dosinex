import { Check, Minus } from "lucide-react";
import { Avatar } from "@/components/recruit/Avatar";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Team and accounts" };

const CAN: [string, boolean | string, boolean | string, boolean | string][] = [
  ["Search, add to roles and message", true, true, false],
  ["Build and send assessments", true, true, false],
  ["Mark answers", true, true, true],
  ["Plan, billing and team", true, false, false],
  ["Audit trail", true, "Own actions", false],
];

/** Who can use this account, and what each fixed role can do. Nothing to configure (rule book §1.4). */
export default async function Team() {
  const { recruiter } = await getRecruitContext();
  const cell = (v: boolean | string) =>
    v === true ? (
      <Check size={16} color="var(--cured)" aria-label="Yes" />
    ) : v === false ? (
      <Minus size={16} className="hr-muted" aria-label="No" />
    ) : (
      <span className="hr-fine">{v}</span>
    );
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Team and accounts</h1>
          <p>Who can use {recruiter.company} on Dosinex, and what each person can do.</p>
        </div>
      </div>
      <section className="hr-card" aria-label="People">
        <div style={{ overflowX: "auto" }}>
          <table className="hr-table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th className="hr-hide-sm">Signs in with</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <span className="hr-row">
                    <Avatar name={recruiter.name} />
                    <span>
                      <b>{recruiter.name}</b>
                      <span className="hr-fine" style={{ display: "block" }}>
                        You
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  <span className="hr-st tone-info">Owner</span>
                </td>
                <td className="hr-hide-sm hr-muted">{recruiter.email}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section className="hr-notice" role="status">
        Inviting teammates is coming next: recruiters who can search and send, and reviewers who only mark. Each person
        signs in with their own email, and the owner can remove anyone at once.
      </section>
      <section className="hr-card" aria-labelledby="can-h">
        <div className="hr-card-h">
          <h2 id="can-h">What each role can do</h2>
          <span className="hr-fine">Fixed roles, nothing to configure</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="hr-table">
            <thead>
              <tr>
                <th>Can</th>
                <th>Owner</th>
                <th>Recruiter</th>
                <th>Reviewer</th>
              </tr>
            </thead>
            <tbody>
              {CAN.map(([what, o, r, v]) => (
                <tr key={what}>
                  <td>{what}</td>
                  <td>{cell(o)}</td>
                  <td>{cell(r)}</td>
                  <td>{cell(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="hr-fine">Nobody on a team ever sees a candidate&apos;s phone or email.</p>
    </main>
  );
}
