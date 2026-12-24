"use client";

import { PASSWORD_MIN, PasswordSignIn, PasswordSignUp } from "@dosinex/recall";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { createAccount, signInHere } from "@/lib/actions";
import type { Result } from "@/lib/result";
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

export function SignInForm({ dosinex }: { dosinex: string }) {
  const f = useDoor({ email: "", password: "" }, PasswordSignIn, signInHere);
  return (
    <form className="stack" onSubmit={f.submit} noValidate aria-label="Sign in">
      <Failed>{f.failed}</Failed>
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
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Your Dosinex password"
        max={128}
        value={f.values.password}
        onChange={f.set("password")}
        error={f.errors.password}
      />
      <Go busy={f.busy} text="Sign in" doing="Signing you in" />
      <p className="row small">
        <Link href="/sign-up">Create an account</Link>
        <a href={`${dosinex}/forgot-password`}>Forgot your password?</a>
      </p>
    </form>
  );
}

export function SignUpForm({ dosinex }: { dosinex: string }) {
  const f = useDoor({ name: "", email: "", password: "", agree: false as boolean }, PasswordSignUp, createAccount);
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
      <p className="small">
        Have a Dosinex account? <Link href="/sign-in">Sign in with it</Link>
      </p>
    </form>
  );
}
