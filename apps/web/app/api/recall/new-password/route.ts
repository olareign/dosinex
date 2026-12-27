import { after } from "next/server";
import { z } from "zod";
import { NewPassword } from "@/content/schemas";
import { resetPasswordOnRecall } from "@/lib/credentials";
import { sendEmail } from "@/lib/email";
import { env, publicSiteUrl } from "@/lib/env";
import { sendPasswordChangedNotice } from "@/lib/password-reset";

const Input = z.object({ token: z.string().min(1).max(200), password: NewPassword });

/** Recall's "choose a new password" page. The token from the email is the permission: long, random and used once. */
export async function POST(request: Request): Promise<Response> {
  const input = Input.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const result = await resetPasswordOnRecall(input.data.token, input.data.password);
  if (!result.ok) return new Response(null, { status: 410 });
  const recall = result.recallOnly && env().RECALL_URL;
  after(() =>
    sendPasswordChangedNotice(result.email, {
      send: sendEmail,
      origin: publicSiteUrl().origin,
      ...(recall && { recall }),
    }),
  );
  return new Response(null, { status: 204 });
}
