import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Door } from "@/components/door";
import { SignUpForm } from "@/components/door-forms";
import { env } from "@/lib/env";
import { currentPerson } from "@/lib/session";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create a free Dosinex Recall account and start practising interviews with your own stories.",
};

export default async function SignUp() {
  // Built for each visitor: the settings and the session are only known then.
  await connection();
  // This page opens even when the API is away.
  if (await currentPerson().catch(() => null)) redirect("/home");
  return (
    <Door
      title="Create your account"
      lead="One account for Recall and Dosinex. Recall is in a private test, so after this you can ask to be let in."
    >
      <SignUpForm dosinex={env().DOSINEX_URL.replace(/\/$/, "")} />
    </Door>
  );
}
