"use client";

import {
  ConfirmSignUp,
  ForgotPassword,
  NewPassword,
  PASSWORD_MIN,
  PasswordSignIn,
  PasswordSignUp,
} from "@dosinex/recall";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { chooseNewPassword, createAccount, forgotPassword, signInHere } from "@/lib/actions";
import type { Result } from "@/lib/result";
import { Modal } from "./modal";
import { useFeedback } from "./feedback";
import { Field, Spinner, useJob } from "./ui";

type Check = {
  safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };
};
/** The first problem of each field, by the same rules the API uses. */
function problems(check: Check, values: object): Record<string, string> {
  const found: Record<string, string> = {};
  for (const i of check.safeParse(values).error?.issues ?? []) found[String(i.path[0])] ??= i.message;
  return found;
}

/** Shows a field's problem once the person leaves it, and clears it as soon as it is right. */
function useDoor<T extends Record<string, string | boolean>>(
  start: T,
  check: Check,
  send: (v: T) => Promise<Result<unknown>>,
) {
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState("");
  const { busy, run } = useJob();
  const set = (name: keyof T & string) => (v: string | boolean) => {
    const next = { ...values, [name]: v };
    setValues(next);
    if (errors[name]) setErrors({ ...errors, [name]: problems(check, next)[name] ?? "" });
  };
  const left = (name: keyof T & string) => () =>
    values[name] && setErrors({ ...errors, [name]: problems(check, values)[name] ?? "" });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const wrong = problems(check, values);
    setErrors(wrong);
    setFailed("");
    const first = Object.keys(values).find((k) => wrong[k]);
    if (first) return form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    run(
      () => send(values),
      undefined,
      (r) => {
        setErrors(r.fields ?? {});
        setFailed(r.fields ? "" : r.message);
      },
    );
  };
  return { values, errors, failed, busy, set, left, submit };
}

const Failed = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="note badn" role="alert">
      <CircleAlert size={18} aria-hidden />
      <span>{children}</span>
    </p>
  ) : null;
const Go = ({ busy, text, doing }: { busy: boolean; text: string; doing: string }) => (
  <button className="btn primary" type="submit" style={{ width: "100%", minHeight: 52 }} disabled={busy}>
    {busy && <Spinner />}
    {busy ? doing : text}
  </button>
);

const Email = ({ f }: { f: ReturnType<typeof useDoor<{ email: string }>> }) => (
  <Field
    label="Email"
    name="email"
    type="email"
    autoComplete="username"
    placeholder="name@example.com"
    max={254}
    value={f.values.email}
    onChange={f.set("email")}
    onLeave={f.left("email")}
    error={f.errors.email}
  />
);

type Place = { dosinex: string; ask?: string; join?: string; desktop?: string };
/** Signing in, with creating an account and a forgotten password in a box over it, so nobody loses their place. */
export function SignInForm({ dosinex, ask, join, desktop }: Place) {
  const after = { ask, join, desktop };
  const f = useDoor({ email: "", password: "" }, PasswordSignIn, (v) => signInHere(v, after));
  const [box, setBox] = useState<"new" | "forgot" | null>(null);
  const shut = () => setBox(null);
  return (
    <>
      <form className="stack" onSubmit={f.submit} noValidate aria-label="Sign in">
        <Failed>{f.failed}</Failed>
        <Email f={f} />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          max={128}
          value={f.values.password}
          onChange={f.set("password")}
          error={f.errors.password}
        />
        <Go busy={f.busy} text="Sign in" doing="Signing you in" />
        <p className="row small">
          <button type="button" className="linkish flush" onClick={() => setBox("new")}>
            Create an account
          </button>
          <button type="button" className="linkish flush" onClick={() => setBox("forgot")}>
            Forgot your password?
          </button>
        </p>
      </form>
      {box === "new" && (
        <Modal title="Create your account" onClose={shut}>
          <SignUpForm dosinex={dosinex} ask={ask} join={join} desktop={desktop} onSignIn={shut} />
        </Modal>
      )}
      {box === "forgot" && (
        <Modal title="Forgot your password?" onClose={shut}>
          <ForgotForm start={f.values.email} onSignIn={shut} />
        </Modal>
      )}
    </>
  );
}

function ForgotForm({ start, onSignIn }: { start: string; onSignIn: () => void }) {
  const [sent, setSent] = useState("");
  const f = useDoor({ email: start }, ForgotPassword, async (v) => {
    const r = await forgotPassword(v);
    if (r.ok) setSent(v.email.trim());
    return r;
  });
  const back = (
    <button type="button" className="btn" onClick={onSignIn}>
      Back to sign in
    </button>
  );
  if (sent)
    return (
      <div className="stack">
        <p role="status" className="wrap">
          If <b>{sent}</b> has an account, a link to choose a new password is on its way. It works once, for an hour.
          Look in your spam folder if it does not come.
        </p>
        {back}
      </div>
    );
  return (
    <form className="stack" onSubmit={f.submit} noValidate aria-label="Forgot your password?">
      <p className="mut">Type your email and we send you a link to choose a new one.</p>
      <Failed>{f.failed}</Failed>
      <Email f={f} />
      <Go busy={f.busy} text="Send the link" doing="Sending" />
      {back}
    </form>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const f = useDoor({ password: "" }, NewPassword, (v) => chooseNewPassword(token, v));
  return (
    <form className="stack" onSubmit={f.submit} noValidate aria-label="Choose a new password">
      <Failed>{f.failed}</Failed>
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Choose a password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        max={128}
        value={f.values.password}
        onChange={f.set("password")}
        onLeave={f.left("password")}
        error={f.errors.password}
      />
      <Go busy={f.busy} text="Save new password" doing="Saving" />
      <p className="small">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}

type NewAccount = { name: string; email: string; password: string; agree: boolean };
const NEEDS_CODE = "CONFIRM_EMAIL";

/** That email has a Dosinex account. The code shows it is theirs, and then the password they chose works on Recall. */
function CodeForm({
  account,
  after,
  onBack,
  signIn,
}: {
  account: NewAccount;
  after: { ask?: string; join?: string; desktop?: string };
  onBack: () => void;
  signIn: ReactNode;
}) {
  const f = useDoor({ code: "" }, ConfirmSignUp, ({ code }) => createAccount({ ...account, code }, after));
  const again = useJob();
  const { toast } = useFeedback();
  const resend = () =>
    again.run(
      () => createAccount(account, after),
      undefined,
      (r) => (r.code === NEEDS_CODE ? toast("A new code is on its way") : toast(r.message, true)),
    );
  return (
    <form className="stack" onSubmit={f.submit} noValidate aria-label="Type the code from your email">
      <p role="status" className="wrap">
        You already have a Dosinex account. To link it and use your new password on Recall, type the code we sent to{" "}
        <b>{account.email.trim()}</b>. Look in your spam folder if it does not come.
      </p>
      <Failed>{f.failed}</Failed>
      <Field
        label="Code"
        name="code"
        autoComplete="one-time-code"
        digits
        placeholder="6 numbers"
        max={6}
        value={f.values.code}
        onChange={f.set("code")}
        error={f.errors.code}
      />
      <Go busy={f.busy} text="Create account" doing="Creating your account" />
      <p className="row small">
        <button type="button" className="linkish flush" onClick={onBack}>
          Back
        </button>
        <button type="button" className="linkish flush" onClick={resend} disabled={again.busy || f.busy}>
          {again.busy ? "Sending" : "Send a new code"}
        </button>
      </p>
      <p className="small">Know your Dosinex password? {signIn}</p>
    </form>
  );
}

/** `onSignIn` closes the box this is in. On its own page, signing in is another page. */
export function SignUpForm({ dosinex, ask, join, desktop, onSignIn }: Place & { onSignIn?: () => void }) {
  const after = { ask, join, desktop };
  const [asked, setAsked] = useState<NewAccount | null>(null);
  const f = useDoor<NewAccount>({ name: "", email: "", password: "", agree: false }, PasswordSignUp, async (v) => {
    const r = await createAccount(v, after);
    if (r.ok || r.code !== NEEDS_CODE) return r;
    setAsked(v);
    return { ok: true, data: undefined };
  });
  const signIn = onSignIn ? (
    <button type="button" className="linkish flush" onClick={onSignIn}>
      Sign in with it
    </button>
  ) : (
    <Link href="/sign-in">Sign in with it</Link>
  );
  if (asked) return <CodeForm account={asked} after={after} onBack={() => setAsked(null)} signIn={signIn} />;
  return (
    <form className="stack" onSubmit={f.submit} noValidate aria-label="Create your account">
      <Failed>{f.failed}</Failed>
      <Field
        label="Your name"
        name="name"
        autoComplete="name"
        placeholder="Ada Obi"
        max={120}
        value={f.values.name}
        onChange={f.set("name")}
        onLeave={f.left("name")}
        error={f.errors.name}
      />
      <Email f={f} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Choose a password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        max={128}
        value={f.values.password}
        onChange={f.set("password")}
        onLeave={f.left("password")}
        error={f.errors.password}
      />
      <div>
        <label className="check">
          <input
            type="checkbox"
            name="agree"
            checked={f.values.agree}
            onChange={(e) => f.set("agree")(e.target.checked)}
            aria-invalid={f.errors.agree ? true : undefined}
            aria-describedby={f.errors.agree ? "agree-e" : undefined}
          />
          <span>
            I agree to the{" "}
            <a href={`${dosinex}/terms`} target="_blank" rel="noopener">
              terms
            </a>{" "}
            and{" "}
            <a href={`${dosinex}/privacy`} target="_blank" rel="noopener">
              privacy policy
            </a>
          </span>
        </label>
        {f.errors.agree && (
          <p className="err" id="agree-e">
            {f.errors.agree}
          </p>
        )}
      </div>
      <Go busy={f.busy} text="Create account" doing="Creating your account" />
      <p className="small">Have a Recall or Dosinex account? {signIn}</p>
    </form>
  );
}
