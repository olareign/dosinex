"use client";

import { ADMIN_PASSWORD_MIN } from "@dosinex/shared";
import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import {
  acceptInviteAction,
  codeAction,
  forgotAction,
  passwordAction,
  resetPasswordAction,
  setupAction,
  type AccessState,
  type ForgotState,
  type SetupState,
} from "@/app/(platform)/admin/access-actions";
import { Button } from "@/components/sp/Button";
import { PasswordInput } from "@/components/sp/PasswordInput";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { Turnstile } from "@/components/sp/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/public-env";
import { CodeInput } from "./Dialog";

export function AccessHead({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="aa-head">
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

function Problem({ children }: { children?: string }) {
  return children ? (
    <p className="aa-error" role="alert">
      {children}
    </p>
  ) : null;
}

/** A real page load on purpose: `Link` to the page someone is already on would keep the message they want to leave. */
function FreshStart({ href, className, children }: { href: string; className: string; children: string }) {
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

const lagosTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .toUpperCase();

function Paused({ until }: { until: string }) {
  return (
    <>
      <AccessHead title="Too many attempts">Sign-in is paused for 15 minutes to keep the account safe.</AccessHead>
      <p className="aa-paused" role="alert">
        Try again at {lagosTime(until)} WAT
      </p>
      <Button href="/admin/forgot">Reset your password</Button>
      <FreshStart className="aa-link" href="/admin/login">
        Back to sign-in
      </FreshStart>
    </>
  );
}

function RanOut({ link }: { link?: boolean }) {
  return (
    <>
      <AccessHead title={link ? "This link no longer works" : "That took too long"}>
        {link
          ? "Links work once and run out. Ask an Owner for a new invitation, or reset your password again."
          : "For safety, each sign-in has ten minutes. Start again with your email and password."}
      </AccessHead>
      <FreshStart className="sp-btn sp-btn--primary" href="/admin/login">
        Go to sign-in
      </FreshStart>
    </>
  );
}

export function PasswordStep({ justReset }: { justReset: boolean }) {
  const [state, action] = useActionState<AccessState, FormData>(passwordAction, {});
  if (state.pausedUntil) return <Paused until={state.pausedUntil} />;
  return (
    <form action={action} noValidate>
      <AccessHead title="Admin sign-in">For invited Dosinex admins only.</AccessHead>
      {justReset && !state.error && (
        <p className="aa-good" role="status">
          Your password is changed. Sign in with the new one.
        </p>
      )}
      <div className="sp-field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          className="sp-input"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="you@company.com"
          defaultValue={state.email}
          required
        />
      </div>
      <div className="sp-field">
        <label htmlFor="password">Password</label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder="Your admin password"
          maxLength={128}
          required
        />
      </div>
      <Problem>{state.error}</Problem>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="admin-login" resetKey={state} />
      <SubmitButton pendingLabel="Checking…">Continue</SubmitButton>
      <Link className="aa-link" href="/admin/forgot">
        Forgot your password?
      </Link>
    </form>
  );
}

export function CodeStep() {
  const [state, action] = useActionState<AccessState, FormData>(codeAction, {});
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [seen, setSeen] = useState(state);
  // A wrong code is cleared, so the next one can be typed straight away.
  if (seen !== state) {
    setSeen(state);
    setCode("");
  }
  if (state.pausedUntil) return <Paused until={state.pausedUntil} />;
  if (state.expired) return <RanOut />;
  return (
    <form action={action} noValidate key={backup ? "backup" : "code"}>
      {backup ? (
        <>
          <AccessHead title="Use a backup code">Type one of the 10 codes you saved. Each works once.</AccessHead>
          <div className="sp-field">
            <label htmlFor="backup">Backup code</label>
            <input
              id="backup"
              name="backup"
              className="sp-input aa-backup"
              placeholder="xxxx-xxxx"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              autoFocus
              required
            />
          </div>
        </>
      ) : (
        <>
          <AccessHead title="Enter your code">
            Open your authenticator app and type the code shown for Dosinex Admin.
          </AccessHead>
          <div className="sp-field">
            <label htmlFor="code">6-digit code</label>
            <CodeInput id="code" name="code" value={code} onChange={setCode} big autoFocus />
          </div>
        </>
      )}
      <Problem>{state.error}</Problem>
      <div>
        <label className="aa-check">
          <input
            type="checkbox"
            name="remember"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            aria-describedby="remember-note"
          />
          Don’t ask for a code here for 30 days
        </label>
        <p id="remember-note" className="aa-small">
          Untick this on a shared computer. You’ll still need your password.
        </p>
      </div>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="admin-code" resetKey={state} />
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      {backup && <p className="aa-small">Lost those too? Ask an Owner to reset your two-step sign-in.</p>}
      <button type="button" className="aa-link" onClick={() => setBackup((b) => !b)}>
        {backup ? "Use my phone instead" : "I don’t have my phone"}
      </button>
      <Link className="aa-link aa-link--quiet" href="/admin/login">
        Back
      </Link>
    </form>
  );
}

/** `details` is null once the codes are out: the page renders again as soon as the person is signed in. */
export function SetupStep({ details }: { details: { qr: ReactNode; key: string } | null }) {
  const [state, action] = useActionState<SetupState, FormData>(setupAction, {});
  const [code, setCode] = useState("");
  if (state.backupCodes) return <BackupCodes codes={state.backupCodes} />;
  if (state.expired) return <RanOut />;
  if (!details)
    return (
      <>
        <AccessHead title="Two-step sign-in is on">You’re signed in and your account is protected.</AccessHead>
        <FreshStart className="sp-btn sp-btn--primary" href="/admin">
          Open the dashboard
        </FreshStart>
      </>
    );
  return (
    <form action={action} noValidate>
      <AccessHead title="Protect your account">
        Scan this with an authenticator app, such as Google Authenticator.
      </AccessHead>
      <div className="aa-scan">
        {details.qr}
        <p>
          <b>Can’t scan it?</b>
          <span>Type this key in the app:</span>
          <code>{details.key}</code>
        </p>
      </div>
      <div className="sp-field">
        <label htmlFor="code">6-digit code from the app</label>
        <CodeInput id="code" name="code" value={code} onChange={setCode} big />
      </div>
      <Problem>{state.error}</Problem>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="admin-setup" resetKey={state} />
      <SubmitButton pendingLabel="Turning it on…">Turn on two-step sign-in</SubmitButton>
    </form>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const [saved, setSaved] = useState(false);
  const [nudge, setNudge] = useState(false);
  return (
    <>
      <AccessHead title="Save your backup codes">
        They let you in if you lose your phone. You won’t see them again.
      </AccessHead>
      <ul className="aa-codes">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <Button
        icon={copied === "yes" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        onClick={() =>
          navigator.clipboard.writeText(codes.join("\n")).then(
            () => setCopied("yes"),
            () => setCopied("failed"),
          )
        }
      >
        {copied === "yes" ? "Copied" : "Copy all codes"}
      </Button>
      {copied === "failed" && <Problem>Copying didn’t work here. Write them down or select them.</Problem>}
      <label className="aa-check">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => {
            setSaved(e.target.checked);
            setNudge(false);
          }}
        />
        I’ve saved these codes
      </label>
      {nudge && <Problem>Save the codes first, then tick the box.</Problem>}
      {saved ? (
        // Loads the page afresh, so the codes do not stay in memory.
        <FreshStart className="sp-btn sp-btn--primary" href="/admin">
          Open the dashboard
        </FreshStart>
      ) : (
        <Button variant="primary" onClick={() => setNudge(true)}>
          Open the dashboard
        </Button>
      )}
    </>
  );
}

export function ChoosePassword({
  kind,
  token,
  who,
}: {
  kind: "invite" | "reset";
  token: string;
  who: { email: string; role: string } | null;
}) {
  const [state, action] = useActionState<AccessState, FormData>(
    kind === "invite" ? acceptInviteAction : resetPasswordAction,
    {},
  );
  if (!who || state.expired) return <RanOut link />;
  return (
    <form action={action} noValidate>
      {kind === "invite" ? (
        <AccessHead title="Set up your admin account">You were invited to help run Dosinex.</AccessHead>
      ) : (
        <AccessHead title="Choose a new password">You’ll be signed out everywhere else.</AccessHead>
      )}
      <p className="aa-who">
        <b>{who.email}</b>
        <span>{who.role}</span>
      </p>
      <input type="hidden" name="token" value={token} />
      {/* Lets a password manager save it under the right account. */}
      <input type="hidden" name="username" autoComplete="username" value={who.email} readOnly />
      <div className="sp-field">
        <label htmlFor="password">New password</label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          placeholder={`At least ${ADMIN_PASSWORD_MIN} characters`}
          maxLength={128}
          required
        />
      </div>
      <div className="sp-field">
        <label htmlFor="again">Repeat password</label>
        <PasswordInput
          id="again"
          name="again"
          autoComplete="new-password"
          placeholder="Type it again"
          maxLength={128}
          required
        />
      </div>
      <Problem>{state.error}</Problem>
      <Turnstile
        siteKey={TURNSTILE_SITE_KEY}
        action={kind === "invite" ? "admin-invite" : "admin-reset"}
        resetKey={state}
      />
      <SubmitButton pendingLabel="Saving…">{kind === "invite" ? "Continue" : "Save password"}</SubmitButton>
      {kind === "invite" && <p className="aa-small">This link works once and expires in 24 hours.</p>}
    </form>
  );
}

export function ForgotStep() {
  const [state, action] = useActionState<ForgotState, FormData>(forgotAction, {});
  if (state.sent)
    return (
      <>
        <AccessHead title="Check your email">
          If that address belongs to an admin, a link is on its way. It works once, for 1 hour.
        </AccessHead>
        <Button href="/admin/login">Back to sign-in</Button>
      </>
    );
  return (
    <form action={action} noValidate>
      <AccessHead title="Reset your password">
        We’ll email you a link. You’ll still need your authenticator app.
      </AccessHead>
      <div className="sp-field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          className="sp-input"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="you@company.com"
          defaultValue={state.email}
          required
        />
      </div>
      <Problem>{state.error}</Problem>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="admin-forgot" resetKey={state} />
      <SubmitButton pendingLabel="Sending…">Email me a link</SubmitButton>
      <Link className="aa-link" href="/admin/login">
        Back to sign-in
      </Link>
    </form>
  );
}
