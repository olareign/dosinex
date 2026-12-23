"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/sp/Field";
import { PasswordInput } from "@/components/sp/PasswordInput";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { Turnstile } from "@/components/sp/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/public-env";
import { signInWithPassword, type PasswordLoginState } from "./actions";

/** Username-or-email and password: the everyday way in. */
export function LoginForm() {
  const [state, action] = useActionState<PasswordLoginState, FormData>(signInWithPassword, {});
  return (
    <form action={action} noValidate>
      {state.error && (
        <p className="sp-alert" role="alert">
          {state.error}
        </p>
      )}
      <Field id="identifier" label="Username or email" required>
        <input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="sp-input"
          placeholder="you@example.com or your page address"
          defaultValue={state.identifier}
        />
      </Field>
      <Field id="password" label="Password" required>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          required
        />
      </Field>
      <Link href="/forgot-password" className="au-forgot">
        Forgot your password?
      </Link>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="login" resetKey={state} />
      <div>
        <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      </div>
    </form>
  );
}
