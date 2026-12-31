import { DesktopAsk, type DesktopAskMade, DesktopAskId } from "@dosinex/recall/desktop";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DesktopAnswer } from "@/components/desktop-answer";
import { SignInForm } from "@/components/door-forms";
import { Logo } from "@/components/shell";
import { ThemeButton } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { env } from "@/lib/env";
import { currentPerson } from "@/lib/session";
import "./desktop.css";

export const metadata: Metadata = { title: "Sign in to the Recall app", referrer: "no-referrer", robots: { index: false } };

/**
 * Where the desktop app sends the person to sign in. The app's challenge and state are kept by the API at once, so the
 * address that stays in the browser's history carries only an id, and the sign-in form brings the person back here.
 */
export default async function DesktopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const asked = DesktopAsk.safeParse({ challenge: query.challenge, state: query.state });
  if (asked.success) {
    let made: DesktopAskMade | null = null;
    try {
      made = await api<DesktopAskMade>("/v1/auth/desktop/asks", { method: "POST", body: asked.data, token: null });
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
    }
    if (made) redirect(`/desktop?ask=${made.id}`);
    return <Frame><Stopped>Recall did not answer just now. Go back to the app and press Sign in with your browser again.</Stopped></Frame>;
  }
  const ask = DesktopAskId.safeParse(query.ask).data;
  if (!ask)
    return (
      <Frame>
        <Stopped>This sign-in link is not right. Go back to the Recall app and press Sign in with your browser again.</Stopped>
      </Frame>
    );
  const me = await currentPerson();
  if (!me || me.isDemo)
    return (
      <Frame>
        <h1>Sign in to use the Recall app</h1>
        <p className="mut">
          {me
            ? "The demo can't sign in the desktop app. Sign in with your own account."
            : "Sign in or create an account, and we'll send you straight back to the app."}
        </p>
        <SignInForm dosinex={env().DOSINEX_URL.replace(/\/$/, "")} desktop={ask} />
      </Frame>
    );
  return (
    <Frame>
      <DesktopAnswer ask={ask} name={me.name || me.email} />
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="asks">
      <div className="row">
        <Logo />
        <ThemeButton />
      </div>
      <section className="card stack">{children}</section>
    </main>
  );
}
const Stopped = ({ children }: { children: React.ReactNode }) => (
  <>
    <h1>This didn't work</h1>
    <p className="mut">{children}</p>
  </>
);
