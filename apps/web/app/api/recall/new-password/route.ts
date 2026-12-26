import { after } from "next/server";
import { z } from "zod";
import { NewPassword } from "@/content/schemas";
import { resetPassword } from "@/lib/credentials";
import { sendEmail } from "@/lib/email";
import { publicSiteUrl } from "@/lib/env";
import { sendPasswordChangedNotice } from "@/lib/password-reset";

const Input = z.object({ token: z.string().min(1).max(200), password: NewPassword });

/** Recall's "choose a new password" page. The token from the email is the permission: long, random and used once. */
export async function POST(request: Request): Promise<Response> {
  const input = Input.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const result = await resetPassword(input.data.token, input.data.password);
  if (!result.ok) return new Response(null, { status: 410 });
  after(() => sendPasswordChangedNotice(result.email, { send: sendEmail, origin: publicSiteUrl().origin }));
  return new Response(null, { status: 204 });
}
