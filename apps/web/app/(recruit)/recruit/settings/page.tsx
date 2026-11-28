import Link from "next/link";
import { RecruiterProfileForm } from "@/components/recruit/RecruiterProfileForm";
import { getRecruitContext } from "@/lib/recruit-context";
import { recruiterSignOut } from "../actions";

export const metadata = { title: "Settings" };

/** Your profile, sign-in and the account itself. */
export default async function RecruiterSettings() {
  const { recruiter } = await getRecruitContext();
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Settings</h1>
          <p>Your profile and sign-in. Candidates see your name and company on messages and invitations.</p>
        </div>
      </div>
      <div className="hr-grid2">
        <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
          <section className="hr-card" aria-labelledby="pf-h">
            <div className="hr-card-h">
              <h2 id="pf-h">Your profile</h2>
            </div>
            <RecruiterProfileForm name={recruiter.name} company={recruiter.company} email={recruiter.email} />
          </section>
          <section className="hr-card" aria-labelledby="sec-h">
            <div className="hr-card-h">
              <h2 id="sec-h">Sign-in and security</h2>
            </div>
            <div className="hr-pad">
              <div className="hr-row" style={{ justifyContent: "space-between" }}>
                <span>
                  <b>Password</b>
                  <span className="hr-fine" style={{ display: "block" }}>
                    We email you a link to set a new one. Other devices are signed out when it changes.
                  </span>
                </span>
                <Link href="/forgot-password" className="sp-btn sp-btn--ghost hr-sm">
                  Change password
                </Link>
              </div>
              <div className="hr-row" style={{ justifyContent: "space-between" }}>
                <span>
                  <b>This device</b>
                  <span className="hr-fine" style={{ display: "block" }}>
                    Sign out here when you are done on a shared computer.
                  </span>
                </span>
                <form action={recruiterSignOut}>
                  <button type="submit" className="sp-btn sp-btn--ghost hr-sm">
                    Log out
                  </button>
                </form>
              </div>
            </div>
          </section>
        </div>
        <aside style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <section className="hr-card hr-pad">
            <h2 style={{ margin: 0, fontSize: "1rem" }}>Elsewhere</h2>
            <Link href="/recruit/billing" className="hr-link">
              Plan and billing
            </Link>
            <Link href="/recruit/team" className="hr-link">
              Team and accounts
            </Link>
            <Link href="/recruit/notifications" className="hr-link">
              Notifications
            </Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
